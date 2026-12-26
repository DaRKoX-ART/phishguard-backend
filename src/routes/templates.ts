import { Router } from "express";
import { z } from "zod";
import { auth } from "../auth.ts";
import { one, query, transaction } from "../db.ts";
import { HttpError, idParam, parse } from "../http.ts";
import { cleanHtml } from "../render.ts";
import { fillTemplate, fillText } from "../render.ts";
import { config } from "../config.ts";

const router = Router();

const template = z.object({
  scenario: z.string().trim().regex(/^[a-z0-9-]{2,60}$/, "lowercase letters, digits and dashes"),
  language: z.enum(["en", "ar", "he"]),
  name: z.string().trim().min(1).max(120),
  difficulty: z.enum(["easy", "medium", "hard"]),
  subject: z.string().trim().min(1).max(200),
  sender_name: z.string().trim().min(1).max(100),
  sender_email: z.string().trim().min(3).max(200),
  body_html: z.string().max(200_000).transform(cleanHtml).refine((h) => h.includes("{{link}}"), "must contain the {{link}} placeholder"),
  // Optional: only required when a campaign actually uses this template for SMS delivery (checked in campaigns.ts).
  sms_text: z.string().trim().max(320).nullish().transform((v) => v || null).refine((v) => v === null || v.includes("{{link}}"), "must contain the {{link}} placeholder"),
  landing_title: z.string().trim().min(1).max(150),
  landing_fields: z.array(z.string().trim().min(1).max(60)).max(6),
  red_flags: z.array(z.string().trim().min(1).max(300)).max(10),
});

const columns = "scenario, language, name, difficulty, subject, sender_name, sender_email, body_html, sms_text, landing_title, landing_fields, red_flags";
const values = (t: z.infer<typeof template>) => [
  t.scenario, t.language, t.name, t.difficulty, t.subject, t.sender_name, t.sender_email, t.body_html, t.sms_text,
  t.landing_title, JSON.stringify(t.landing_fields), JSON.stringify(t.red_flags),
];

async function ensureUnique(scenario: string, language: string, exceptId = 0) {
  if (await one("SELECT 1 FROM templates WHERE scenario=$1 AND language=$2 AND id<>$3", [scenario, language, exceptId])) {
    throw new HttpError(409, "This scenario already has a template in this language");
  }
}

router.get("/templates", auth("admin", "hr"), async (_req, res) => {
  res.json(await query("SELECT * FROM templates ORDER BY scenario, language"));
});

router.post("/templates/:id/preview", auth("admin", "hr"), async (req, res) => {
  const { employee_id } = parse(z.object({ employee_id: z.number().int().positive() }), req.body);
  const t = await one("SELECT subject,body_html,language FROM templates WHERE id=$1", [idParam(req)]);
  const employee = await one("SELECT name,email,department FROM employees WHERE id=$1", [employee_id]);
  if (!t || !employee) throw new HttpError(404, "Template or employee not found");
  const values = { ...employee, link: `${config.appUrl}/preview` };
  res.json({ html: fillTemplate(t.body_html, values), subject: fillText(t.subject, values), language: t.language });
});

router.post("/templates", auth("admin"), async (req, res) => {
  const t = parse(template, req.body);
  await ensureUnique(t.scenario, t.language);
  res.status(201).json(await one(`INSERT INTO templates (${columns}) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) RETURNING *`, values(t)));
});

router.put("/templates/:id", auth("admin"), async (req, res) => {
  const id = idParam(req);
  const t = parse(template, req.body);
  await ensureUnique(t.scenario, t.language, id);
  const updated = await transaction(async (run) => {
    const [existing] = await run("SELECT id FROM templates WHERE id=$1 FOR UPDATE", [id]);
    if (!existing) throw new HttpError(404, "Not found");
    if ((await run("SELECT 1 FROM campaigns WHERE template_id=$1 UNION SELECT 1 FROM recipients WHERE template_id=$1", [id])).length) {
      throw new HttpError(409, "This template is used by a campaign. Duplicate it to create an editable version without changing campaign history.");
    }
    const [saved] = await run(
      `UPDATE templates SET (${columns}) = ($2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) WHERE id = $1 RETURNING *`,
      [id, ...values(t)],
    );
    return saved;
  });
  res.json(updated);
});

router.delete("/templates/:id", auth("admin"), async (req, res) => {
  const id = idParam(req);
  if (await one("SELECT 1 FROM campaigns WHERE template_id=$1 UNION SELECT 1 FROM recipients WHERE template_id=$1", [id])) {
    throw new HttpError(409, "This template is used by a campaign");
  }
  await query("DELETE FROM templates WHERE id = $1", [id]);
  res.status(204).end();
});

export default router;
