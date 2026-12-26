import { Router, type Request } from "express";
import { z } from "zod";
import { once } from "node:events";
import { auth } from "../auth.ts";
import { transaction } from "../db.ts";
import { HttpError, parse } from "../http.ts";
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
  const where = ["(r.sent_at IS NOT NULL OR r.error IS NOT NULL)"];
  const add = (sql: string, value: unknown) => { params.push(value); where.push(sql.replace("?", `$${params.length}`)); };
  if (f.campaign) add("r.campaign_id = ?", f.campaign);
  if (f.department) add("e.department = ?", f.department);
  if (f.employee) add("e.id = ?", f.employee);
  if (f.from) add("r.sent_at >= ?::date", f.from);
  if (f.to) add("r.sent_at < ?::date + 1", f.to);
  const from = `FROM recipients r JOIN employees e ON e.id = r.employee_id JOIN campaigns c ON c.id = r.campaign_id
                JOIN templates t ON t.id = r.template_id WHERE ${where.join(" AND ")}`;
  return { from, params, criteria: where.slice(1).join(' AND ') || 'TRUE' };
}

const scored = <T extends { sent: number; clicked: number; submitted: number; reported: number }>(row: T) => {
  const risk = riskScore(row);
  return { ...row, risk, level: riskLevel(risk) };
};

// Early/late improvement is computed in SQL below; it remains observational, not causal evidence.

router.get("/reports", auth("admin", "hr"), async (req, res) => {
  const { from, params, criteria } = scope(req);
  const result = await transaction(async run=>{
    await run("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY");
    await run("SET LOCAL statement_timeout='10s'");
    const truncated: string[]=[];
    const group = async (key: string, select: string, by: string, order: string, limit=200) => {
      const rows=await run(`SELECT ${select}, ${counts} ${from} GROUP BY ${by} ORDER BY ${order} LIMIT ${limit+1}`,params);
      if (rows.length>limit) truncated.push(key);
      return rows.slice(0,limit).map(scored);
    };
    const [all]=await run(`SELECT ${counts} ${from}`,params);
    const totals=scored(all as any);
    const departments=await group('departments','e.department','e.department','e.department');
    const templates=await group('templates','t.scenario, MIN(t.name) AS name','t.scenario','t.scenario');
    const campaigns=(await group('campaigns','c.id,c.name,c.launched_at','c.id,c.name,c.launched_at','c.launched_at DESC,c.id DESC')).reverse();
    const days=await run(`SELECT to_char(r.sent_at,'YYYY-MM-DD') AS day, ${counts} ${from} AND r.sent_at IS NOT NULL GROUP BY 1 ORDER BY 1 DESC LIMIT 366`,params);
    if (days.length>365) truncated.push('timeline');
    const timeline=days.slice(0,365).reverse();
    const risky=(await run(`WITH employee_counts AS (SELECT e.id,e.name,e.department,${counts} ${from} GROUP BY e.id,e.name,e.department),
      scores AS (SELECT *,GREATEST(0,LEAST(100,COALESCE(round((clicked*50.0+submitted*50.0-reported*25.0)/NULLIF(sent,0)),0)))::int AS risk FROM employee_counts)
      SELECT * FROM scores WHERE risk>0 ORDER BY risk DESC,id LIMIT 10`,params)).map(scored);
    const trends=await run(`WITH ordered AS (
        SELECT e.id,e.name,e.department,(r.clicked_at IS NOT NULL)::int AS clicked,
          row_number() OVER (PARTITION BY e.id ORDER BY c.launched_at,c.id,r.id) AS rn,count(*) OVER (PARTITION BY e.id) AS n
        ${from} AND c.launched_at IS NOT NULL AND r.sent_at IS NOT NULL),
      rates AS (SELECT id,MIN(name) AS name,MIN(department) AS department,MAX(n)::int AS campaigns,
        round(100.0*AVG(CASE WHEN rn <= (n+1)/2 THEN clicked END))::int AS "earlyRate",
        round(100.0*AVG(CASE WHEN rn > (n+1)/2 THEN clicked END))::int AS "lateRate"
        FROM ordered WHERE n>=3 GROUP BY id),
      deltas AS (SELECT *,"earlyRate"-"lateRate" AS delta FROM rates),
      ranked AS (SELECT *,row_number() OVER (ORDER BY delta DESC,id) AS positive_rank,row_number() OVER (ORDER BY delta,id) AS negative_rank FROM deltas)
      SELECT id,name,department,campaigns,"earlyRate","lateRate",delta FROM ranked WHERE (delta>0 AND positive_rank<=5) OR (delta<0 AND negative_rank<=5) ORDER BY delta DESC,id`,params);
    const improvement={mostImproved:trends.filter(r=>r.delta>0),worsening:trends.filter(r=>r.delta<0).sort((a,b)=>a.delta-b.delta)};
    const [delivery]=await run(`SELECT count(*) FILTER (WHERE m.provider_status='delivered')::int AS delivered,
      count(*) FILTER (WHERE m.provider_status IN ('bounced','failed','suppressed'))::int AS bounced,
      count(*) FILTER (WHERE m.state='review')::int AS needs_review
      FROM mail_jobs m JOIN recipients r ON r.id=m.recipient_id JOIN employees e ON e.id=r.employee_id JOIN campaigns c ON c.id=r.campaign_id
      WHERE m.kind='campaign' AND ${criteria}`,params);
    return {totals,departments,templates,campaigns,risky,timeline,improvement,delivery,limits:{groupRows:200,timelineDays:365,truncated}};
  });
  res.json(result);
});

router.get("/reports/export.csv", auth("admin", "hr"), async (req, res) => {
  const { from, params } = scope(req);
  const columns = ["campaign", "employee", "email", "department", "sent_at", "opened_at", "clicked_at", "submitted_at", "reported_at", "educated_at"];
  const abort=new AbortController();
  res.once('close',()=>abort.abort());
  try { await transaction(async run=>{
    await run("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY");
    await run("SET LOCAL statement_timeout='10s'");
    const [total]=await run(`SELECT count(*)::int AS n ${from}`,params);
    if (total.n>100_000) throw new HttpError(413,'Export exceeds 100,000 rows. Narrow the date range or campaign filter.');
    res.type('text/csv; charset=utf-8').attachment('phishguard-report.csv').set('X-Report-Rows',String(total.n));
    res.write('\uFEFF'+columns.map(csvCell).join(',')+'\r\n');
    let after=0;
    while (!abort.signal.aborted) {
      const rows=await run(`SELECT r.id,c.name AS campaign,e.name AS employee,e.email,e.department,r.sent_at,r.opened_at,r.clicked_at,
        r.submitted_at,r.reported_at,r.educated_at ${from} AND r.id>$${params.length+1} ORDER BY r.id LIMIT 500`,[...params,after]);
      if (!rows.length) break;
      for (const row of rows) if (!res.write(columns.map(c=>csvCell(row[c])).join(',')+'\r\n')) await once(res,'drain',{signal:abort.signal});
      after=rows[rows.length-1].id;
    }
  }); if (!res.destroyed) res.end(); }
  catch(error) { if (!abort.signal.aborted) throw error; }
});

export default router;
