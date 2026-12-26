// Isolated, repeatable baseline: inbox delivery only, never sends email/SMS or uses persisted data.
import assert from "node:assert/strict";
import { performance } from "node:perf_hooks";
import type { AddressInfo } from "node:net";
process.env.DATABASE_URL = "";
process.env.NODE_ENV = "test";
const { initDb, query } = await import("../src/db.ts");
const { createApp } = await import("../src/app.ts");
const { signToken } = await import("../src/auth.ts");
const db = await initDb("memory://");
const size = 1000;
await query("INSERT INTO users (email,name,password_hash,role) VALUES ('load@test.demo','Load test','unused','admin')");
await query(`INSERT INTO templates (scenario,language,name,subject,sender_name,sender_email,body_html,landing_title)
  VALUES ('capacity','en','Capacity','Hello','IT','it@test.demo','<a href="{{link}}">Open</a>','Sign in')`);
const server = createApp().listen(0);
const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
const headers = { Authorization: `Bearer ${signToken(1)}`, "Content-Type": "application/json" };
async function post(path: string, body: unknown) {
  const res = await fetch(base + path, { method: "POST", headers, body: JSON.stringify(body) });
  assert.ok(res.ok, `${path}: ${res.status}`);
  return res.status === 204 ? null : res.json();
}
try {
  const start = performance.now();
  const imported = await post("/employees/import", { rows: Array.from({ length: size }, (_, i) => ({ name: `Test ${i}`, email: `test${i}@test.demo`, department: `Department ${i % 5}` })) });
  assert.equal(imported.imported, size);
  const importedAt = performance.now();
  const employees = await query("SELECT id FROM employees");
  const campaign = await post("/campaigns", { name: "Capacity baseline", template_id: 1, delivery: "inbox", employee_ids: employees.map((e) => e.id) });
  const createdAt = performance.now();
  await post(`/campaigns/${campaign.id}/launch`, {});
  const launchedAt = performance.now();
  const report = await fetch(base + "/reports", { headers });
  const data = await report.json();
  assert.equal(data.totals.sent, size);
  const firstToken = (await query("SELECT token FROM recipients ORDER BY id LIMIT 1"))[0].token;
  await post(`/t/${firstToken}/click`, {});
  assert.equal((await query("SELECT count(*)::int AS n FROM recipients WHERE clicked_at IS NOT NULL"))[0].n, 1);
  console.log(JSON.stringify({ measured_at: new Date().toISOString(), recipients: size, delivery: "inbox", database: "in-memory PGlite", import_ms: Math.round(importedAt - start), campaign_create_ms: Math.round(createdAt - importedAt), launch_ms: Math.round(launchedAt - createdAt), report_and_click_ms: Math.round(performance.now() - launchedAt), assertions: "passed", limitation: "Single local batch; does not establish concurrent SMTP throughput, delivery, availability or an SLA." }, null, 2));
} finally { server.close(); await db.close(); }
