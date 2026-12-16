// Public endpoints used by recipients. The unguessable token is the only credential.
import { Router, type Request } from "express";
import { rateLimit } from "express-rate-limit";
import { one, query } from "../db.ts";
import { HttpError } from "../http.ts";
import { fillText } from "../render.ts";
import { config } from "../config.ts";

const router = Router();
const PIXEL = Buffer.from("R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7", "base64");

router.use("/t", rateLimit({ windowMs: 60_000, limit: 300 }));

const find = (token: unknown) =>
  one(
    `SELECT r.id, e.name AS employee_name, e.email AS employee_email, e.department, t.language, t.scenario, t.subject, t.sender_name, t.sender_email, t.landing_title, t.landing_fields, t.red_flags
       FROM recipients r JOIN templates t ON t.id = r.template_id
       JOIN campaigns c ON c.id = r.campaign_id
       JOIN employees e ON e.id = r.employee_id
      WHERE r.token = $1 AND c.status IN ('running','completed')`,
    [String(token)],
  );

async function required(req: Request) {
  const recipient = await find(req.params.token);
  if (!recipient) throw new HttpError(404, "Invalid link");
  return recipient;
}

// Each stage implies the earlier ones, and only the first occurrence is kept.
const stages = {
  open: ["opened_at"],
  click: ["opened_at", "clicked_at"],
  submit: ["opened_at", "clicked_at", "submitted_at"],
  educated: ["educated_at"],
  report: ["opened_at", "reported_at"],
} as const;

/** Results are frozen once a campaign is completed; education can still be finished. */
const record = (id: number, stage: keyof typeof stages) =>
  query(
    `UPDATE recipients r SET ${stages[stage].map((c) => `${c} = COALESCE(r.${c}, now())`).join(", ")}
      WHERE r.id = $1 ${stage === "educated" ? "" : "AND EXISTS (SELECT 1 FROM campaigns c WHERE c.id = r.campaign_id AND c.status = 'running')"}`,
    [id],
  );

router.get("/t/:token/pixel.gif", async (req, res) => {
  const recipient = await find(req.params.token);
  if (recipient) await record(recipient.id, "open");
  res.set("Cache-Control", "no-store").type("gif").send(PIXEL);
});

router.get("/t/:token", async (req, res) => {
  const { id, employee_name, employee_email, department, ...info } = await required(req);
  const values={name:employee_name,email:employee_email,department,link:`${config.appUrl}/l/${req.params.token}`};
  res.json({...info,subject:fillText(info.subject,values),landing_title:fillText(info.landing_title,values)});
});

// The normal frontend sends no field values. Any body from other clients is ignored and never stored.
router.post("/t/:token/:stage", async (req, res) => {
  const stage = String(req.params.stage);
  if (!Object.hasOwn(stages, stage)) throw new HttpError(404, "Not found");
  await record((await required(req)).id, stage as keyof typeof stages);
  res.status(204).end();
});

export default router;
