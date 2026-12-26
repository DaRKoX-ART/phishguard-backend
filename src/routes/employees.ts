import { Router } from "express";
import { z } from "zod";
import { auth } from "../auth.ts";
import { one, query } from "../db.ts";
import { HttpError, idParam, parse } from "../http.ts";
import { isPhone } from "../sms.ts";

const router = Router();

const employee = z.object({
  email: z.string().trim().pipe(z.email().max(200)).transform((v) => v.toLowerCase()),
  name: z.string().trim().min(1).max(100),
  department: z.string().trim().max(80).default("General").transform((v) => v || "General"),
  language: z.enum(["en", "ar", "he"]).catch("en"),
  job_title: z.string().trim().max(100).default(""),
  // International format, e.g. +15551234567. Never required: SMS is an optional, opt-in channel.
  phone: z.string().trim().max(20).default("").transform((v) => v || null).refine((v) => v === null || isPhone(v), "use international format, e.g. +15551234567"),
});

// sms_consent is deliberately not part of this schema: it can only change through
// POST /employees/:id/sms-consent, a separate explicit action, never a side effect of adding
// or importing an employee.
const upsert = (e: z.infer<typeof employee>) =>
  one(
    `INSERT INTO employees (email, name, department, language, job_title, phone) VALUES ($1,$2,$3,$4,$5,$6)
     ON CONFLICT (email) DO UPDATE SET name = $2, department = $3, language = $4, job_title = $5, phone = $6 RETURNING *`,
    [e.email, e.name, e.department, e.language, e.job_title, e.phone],
  );

router.get("/employees", auth("admin", "hr"), async (_req, res) => {
  res.json(await query("SELECT * FROM employees ORDER BY department, name"));
});

router.post("/employees", auth("admin"), async (req, res) => {
  res.status(201).json(await upsert(parse(employee, req.body)));
});

/** CSV is split into rows by the browser; every row is validated again here. */
router.post("/employees/import", auth("admin"), async (req, res) => {
  const { rows } = parse(z.object({ rows: z.array(z.record(z.string(), z.string())).max(5000) }), req.body);
  let imported = 0;
  const errors: { row: number; error: string }[] = [];
  for (const [index, row] of rows.entries()) {
    const result = employee.safeParse({ ...row, job_title: row.job_title ?? row.role });
    if (!result.success) {
      errors.push({ row: index + 2, error: `${result.error.issues[0].path.join(".")}: ${result.error.issues[0].message}` });
      continue;
    }
    await upsert(result.data);
    imported++;
  }
  res.json({ imported, errors });
});

router.put("/employees/:id", auth("admin"), async (req, res) => {
  const e = parse(employee, req.body);
  const id = idParam(req);
  if (await one("SELECT 1 FROM employees WHERE email = $1 AND id <> $2", [e.email, id])) {
    throw new HttpError(409, "Another employee has this email");
  }
  const updated = await one(
    "UPDATE employees SET email=$2, name=$3, department=$4, language=$5, job_title=$6, phone=$7 WHERE id=$1 RETURNING *",
    [id, e.email, e.name, e.department, e.language, e.job_title, e.phone],
  );
  if (!updated) throw new HttpError(404, "Not found");
  res.json(updated);
});

/** The one and only way an employee can be marked as having agreed to receive training SMS messages. */
router.post("/employees/:id/sms-consent", auth("admin"), async (req, res) => {
  const { consent } = parse(z.object({ consent: z.boolean() }), req.body);
  const id = idParam(req);
  if (consent && !(await one("SELECT 1 FROM employees WHERE id = $1 AND phone IS NOT NULL", [id]))) {
    throw new HttpError(400, "Add a phone number for this employee before enabling SMS consent");
  }
  const updated = await one("UPDATE employees SET sms_consent = $2 WHERE id = $1 RETURNING *", [id, consent]);
  if (!updated) throw new HttpError(404, "Not found");
  res.json(updated);
});

router.delete("/employees/:id", auth("admin"), async (req, res) => {
  try {
    await query("DELETE FROM employees WHERE id = $1", [idParam(req)]);
  } catch (error) {
    if (["23503", "23001"].includes((error as { code?: string }).code ?? "")) {
      throw new HttpError(409, "This employee is referenced by campaign history and cannot be deleted. Historical results have been preserved.");
    }
    throw error;
  }
  res.status(204).end();
});

export default router;
