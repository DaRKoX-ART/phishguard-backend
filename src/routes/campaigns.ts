import { randomBytes } from "node:crypto";
import { Router } from "express";
import { z } from "zod";
import { auth } from "../auth.ts";
import { one, query, transaction, type Db } from "../db.ts";
import { deliver, launch } from "../delivery.ts";
import { HttpError, idParam, parse } from "../http.ts";
import { emailEnabled, recipientAllowed } from "../mailer.ts";
import { smsEnabled } from "../sms.ts";
import { counts } from "../stats.ts";

const router = Router();

const campaign = z.object({
  name: z.string().trim().min(1).max(120),
  description: z.string().trim().max(500).default(""),
  template_id: z.number().int().positive(),
  delivery: z.enum(["inbox", "email", "sms"]),
  scheduled_at: z.iso.datetime({ offset: true }).nullish(),
  employee_ids: z.array(z.number().int().positive()).min(1, "choose at least one employee").max(5000),
});

const listSql = (where: string) =>
  `SELECT c.*, t.name AS template_name, ${counts}
     FROM campaigns c JOIN templates t ON t.id = c.template_id LEFT JOIN recipients r ON r.campaign_id = c.id
     ${where} GROUP BY c.id, t.name ORDER BY c.created_at DESC`;

async function findCampaign(id: number) {
  const found = await one(listSql("WHERE c.id = $1"), [id]);
  if (!found) throw new HttpError(404, "Campaign not found");
  return found;
}

async function validate(body: z.infer<typeof campaign>) {
  const template = await one("SELECT id, scenario, sms_text FROM templates WHERE id = $1", [body.template_id]);
  if (!template) throw new HttpError(400, "Template not found");
  const employees = await query("SELECT id, email, language, phone, sms_consent FROM employees WHERE id = ANY($1::int[])", [body.employee_ids]);
  if (!employees.length) throw new HttpError(400, "No matching employees");
  if (employees.length !== new Set(body.employee_ids).size) throw new HttpError(400, "One or more selected employees no longer exist. Refresh the employee list.");
  if (body.delivery === "email") {
    if (!emailEnabled()) throw new HttpError(400, "Email delivery is not configured on the server");
    const blocked = employees.filter((e) => !recipientAllowed(e.email));
    if (blocked.length) throw new HttpError(400, `${blocked.length} address(es) are outside the allowed domains, e.g. ${blocked[0].email}`);
  }
  if (body.delivery === "sms") {
    if (!smsEnabled()) throw new HttpError(400, "Custom SMS campaigns need a configured live Twilio account. Trial accounts support verification with provider templates only.");
    if (!template.sms_text) throw new HttpError(400, "This template has no SMS text — add one before using it for an SMS campaign");
    const blocked = employees.filter((e) => !e.sms_consent || !e.phone);
    if (blocked.length) throw new HttpError(400, `${blocked.length} employee(s) have not given SMS consent, e.g. ${blocked[0].email}`);
  }
  return { template, employees };
}

/** Each employee gets the scenario in their own language when that translation exists. */
async function setRecipients(campaignId: number, { template, employees }: Awaited<ReturnType<typeof validate>>, run: Db["query"]) {
  const variants = await run("SELECT id, language FROM templates WHERE scenario = $1", [template.scenario]);
  await run("DELETE FROM recipients WHERE campaign_id = $1", [campaignId]);
  for (const employee of employees) {
    const variant = variants.find((v) => v.language === employee.language);
    await run("INSERT INTO recipients (campaign_id, employee_id, template_id, token) VALUES ($1,$2,$3,$4)", [
      campaignId, employee.id, variant?.id ?? template.id, randomBytes(24).toString("base64url"),
    ]);
  }
}

const schedule = (body: z.infer<typeof campaign>) => [body.scheduled_at ?? null, body.scheduled_at ? "scheduled" : "draft"];

router.get("/campaigns", auth("admin", "hr"), async (_req, res) => {
  res.json(await query(listSql("")));
});

router.get("/campaigns/:id", auth("admin", "hr"), async (req, res) => {
  const found = await findCampaign(idParam(req));
  // The personal link token is only exposed to admins.
  const recipients = await query(
    `SELECT r.id, r.employee_id, r.error, r.sent_at, r.opened_at, r.clicked_at, r.submitted_at, r.educated_at, r.reported_at,
            e.name, e.email, e.department, m.state AS delivery_state, m.provider_status, m.provider_event_at, m.last_error AS delivery_note ${res.locals.user.role === "admin" ? ", r.token, m.provider_message_id" : ""}
       FROM recipients r JOIN employees e ON e.id = r.employee_id LEFT JOIN mail_jobs m ON m.recipient_id=r.id AND m.kind='campaign' WHERE r.campaign_id = $1 ORDER BY e.name`,
    [found.id],
  );
  res.json({ ...found, recipients });
});

router.post("/campaigns", auth("admin"), async (req, res) => {
  const body = parse(campaign, req.body);
  const checked = await validate(body);
  const id = await transaction(async (run) => {
    const [{ id }] = await run(
      "INSERT INTO campaigns (name, description, template_id, delivery, scheduled_at, status) VALUES ($1,$2,$3,$4,$5,$6) RETURNING id",
      [body.name, body.description, body.template_id, body.delivery, ...schedule(body)],
    );
    await setRecipients(id, checked, run);
    return id;
  });
  res.status(201).json(await findCampaign(id));
});

router.put("/campaigns/:id", auth("admin"), async (req, res) => {
  const id = idParam(req);
  const body = parse(campaign, req.body);
  const checked = await validate(body);
  await transaction(async (run) => {
    const [current] = await run("SELECT status FROM campaigns WHERE id=$1 FOR UPDATE", [id]);
    if (!current) throw new HttpError(404, "Campaign not found");
    if (!["draft", "scheduled"].includes(current.status)) throw new HttpError(409, "Only campaigns that have not started can be edited");
    await run(
      "UPDATE campaigns SET name=$2, description=$3, template_id=$4, delivery=$5, scheduled_at=$6, status=$7 WHERE id=$1",
      [id, body.name, body.description, body.template_id, body.delivery, ...schedule(body)],
    );
    await setRecipients(id, checked, run);
  });
  res.json(await findCampaign(id));
});

router.post("/campaigns/:id/launch", auth("admin"), async (req, res) => {
  const id = idParam(req);
  const { delivery } = await findCampaign(id);
  if (!(await launch(id))) throw new HttpError(409, "Campaign was already launched");
  // Email can take minutes for large lists, so it continues in the background.
  const sending = deliver(id).catch((error) => console.error("delivery failed", error));
  if (delivery === "inbox") await sending;
  res.json(await findCampaign(id));
});

router.post("/campaigns/:id/complete", auth("admin"), async (req, res) => {
  const done = await one("UPDATE campaigns SET status='completed', completed_at=now() WHERE id=$1 AND status='running' AND NOT EXISTS (SELECT 1 FROM recipients WHERE campaign_id=$1 AND sent_at IS NULL AND error IS NULL) RETURNING id", [idParam(req)]);
  if (!done) throw new HttpError(409, "Only a running campaign with no pending deliveries can be completed");
  res.json(await findCampaign(done.id));
});

router.delete("/campaigns/:id", auth("admin"), async (req, res) => {
  const id=idParam(req);
  await transaction(async run=>{
    await run('SELECT id FROM campaigns WHERE id=$1 FOR UPDATE',[id]);
    if ((await run("SELECT id FROM mail_jobs WHERE content_id IN (SELECT id FROM mail_content WHERE campaign_id=$1) AND state='sending' LIMIT 1",[id])).length) throw new HttpError(409,'Delivery is in progress. Wait for the worker before deleting this campaign.');
    await run('DELETE FROM campaigns WHERE id=$1',[id]);
  });
  res.status(204).end();
});

export default router;
