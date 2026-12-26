import { Router, type Request } from "express";
import { z } from "zod";
import { auth } from "../auth.ts";
import { one, query } from "../db.ts";
import { parse } from "../http.ts";
import { counts, csvCell, riskLevel, riskScore } from "../stats.ts";

const router = Router();

const filters = z.object({
  campaign: z.coerce.number().int().positive().optional(),
  department: z.string().max(80).optional(),
  employee: z.coerce.number().int().positive().optional(),
  from: z.iso.date().optional(),
  to: z.iso.date().optional(),
}).refine((value) => !value.from || !value.to || value.from <= value.to, {
  message: "The start date must not be after the end date", path: ["to"],
});

function scope(req: Request) {
  const f = parse(filters, req.query);
  const params: unknown[] = [];
  const where = ["r.sent_at IS NOT NULL"];
  const add = (sql: string, value: unknown) => { params.push(value); where.push(sql.replace("?", `$${params.length}`)); };
  if (f.campaign) add("r.campaign_id = ?", f.campaign);
  if (f.department) add("e.department = ?", f.department);
  if (f.employee) add("e.id = ?", f.employee);
  if (f.from) add("r.sent_at >= ?::date", f.from);
  if (f.to) add("r.sent_at < ?::date + 1", f.to);
  const from = `FROM recipients r JOIN employees e ON e.id = r.employee_id JOIN campaigns c ON c.id = r.campaign_id
                JOIN templates t ON t.id = r.template_id WHERE ${where.join(" AND ")}`;
  return { from, params };
}

const scored = <T extends { sent: number; clicked: number; submitted: number; reported: number }>(row: T) => {
  const risk = riskScore(row);
  return { ...row, risk, level: riskLevel(risk) };
};

/**
 * For each employee with at least 3 sent campaigns in scope, compares their click rate in
 * their earlier campaigns against their later ones. This is observational evidence;
 * it does not establish that training caused a change in behaviour.
 */
function improvementTrend(rows: { employee_id: number; name: string; department: string; launched_at: string; clicked: boolean }[]) {
  const byEmployee = new Map<number, { name: string; department: string; clicked: boolean }[]>();
  for (const r of rows) {
    if (!byEmployee.has(r.employee_id)) byEmployee.set(r.employee_id, []);
    byEmployee.get(r.employee_id)!.push({ name: r.name, department: r.department, clicked: r.clicked });
  }
  const entries = [...byEmployee.entries()]
    .filter(([, campaigns]) => campaigns.length >= 3)
    .map(([id, campaigns]) => {
      const mid = Math.ceil(campaigns.length / 2);
      const early = campaigns.slice(0, mid);
      const late = campaigns.slice(mid);
      const rate = (group: typeof campaigns) => Math.round((group.filter((c) => c.clicked).length / group.length) * 100);
      const earlyRate = rate(early);
      const lateRate = rate(late);
      return { id, name: campaigns[0].name, department: campaigns[0].department, campaigns: campaigns.length, earlyRate, lateRate, delta: earlyRate - lateRate };
    });
  const mostImproved = entries.filter((e) => e.delta > 0).sort((a, b) => b.delta - a.delta).slice(0, 5);
  const worsening = entries.filter((e) => e.delta < 0).sort((a, b) => a.delta - b.delta).slice(0, 5);
  return { mostImproved, worsening };
}

router.get("/reports", auth("admin", "hr"), async (req, res) => {
  const { from, params } = scope(req);
  const group = async (select: string, by: string, order: string) =>
    (await query(`SELECT ${select}, ${counts} ${from} GROUP BY ${by} ORDER BY ${order}`, params)).map(scored);

  const totals = scored((await one(`SELECT ${counts} ${from}`, params)) as any);
  const departments = await group("e.department", "e.department", "e.department");
  const templates = await group("t.scenario, MIN(t.name) AS name", "t.scenario", "t.scenario");
  const campaigns = await group("c.id, c.name, c.launched_at", "c.id, c.name, c.launched_at", "c.launched_at");
  const employees = await group("e.id, e.name, e.email, e.department", "e.id, e.name, e.email, e.department", "e.name");
  const timeline = await query(`SELECT to_char(r.sent_at, 'YYYY-MM-DD') AS day, ${counts} ${from} GROUP BY 1 ORDER BY 1`, params);
  const risky = employees.filter((e) => e.risk > 0).sort((a, b) => b.risk - a.risk).slice(0, 10);
  const perEmployeeCampaign = await query(
    `SELECT e.id AS employee_id, e.name, e.department, c.launched_at, (r.clicked_at IS NOT NULL) AS clicked
     ${from} AND c.launched_at IS NOT NULL ORDER BY e.id, c.launched_at`,
    params,
  );
  const improvement = improvementTrend(perEmployeeCampaign as any);
  res.json({ totals, departments, templates, campaigns, risky, timeline, improvement });
});

router.get("/reports/export.csv", auth("admin", "hr"), async (req, res) => {
  const { from, params } = scope(req);
  const columns = ["campaign", "employee", "email", "department", "sent_at", "opened_at", "clicked_at", "submitted_at", "reported_at", "educated_at"];
  const rows = await query(
    `SELECT c.name AS campaign, e.name AS employee, e.email, e.department, r.sent_at, r.opened_at, r.clicked_at,
            r.submitted_at, r.reported_at, r.educated_at ${from} ORDER BY c.id, e.name`,
    params,
  );
  const lines = [columns, ...rows.map((row) => columns.map((c) => row[c]))].map((line) => line.map(csvCell).join(","));
  // The byte order mark makes Excel read Arabic and Hebrew correctly.
  res.type("text/csv; charset=utf-8").attachment("phishguard-report.csv").send("﻿" + lines.join("\r\n"));
});

export default router;
