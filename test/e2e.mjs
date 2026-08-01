// End-to-end test against a REAL Postgres engine (PGlite, in-memory) using the
// exact same route handlers the production server uses.
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { createApp } from "../src/app.ts";
import { CREATE_SQL } from "../src/schema-sql.ts";

const assert = (cond, msg) => { if (!cond) { console.error("FAIL:", msg); process.exit(1); } };

const pg = new PGlite();
await pg.exec(CREATE_SQL);
const db = drizzle(pg);
const app = createApp(db);
const server = app.listen(0);
const base = `http://127.0.0.1:${server.address().port}`;

// 1) health
let r = await fetch(base + "/health"); let j = await r.json();
assert(j.ok === true, "health");

// 2) save a campaign report (mirrors the frontend campaign object shape)
const campaign = {
  id: "camp-test-1", name: "Q3 Security Awareness", department: "Engineering",
  language: "en", description: "test", templateId: "microsoft-office-365-verification",
  status: "active", createdAt: new Date().toISOString(),
  employees: [
    { id: "emp-1", name: "Omar", email: "omar@company.demo", department: "Engineering", language: "en", role: "Dev" },
    { id: "emp-2", name: "Lina", email: "lina@company.demo", department: "Engineering", language: "ar", role: "QA" },
  ],
  events: [
    { employeeId: "emp-1", type: "open", templateId: "t1", timestamp: new Date().toISOString() },
    { employeeId: "emp-1", type: "click", templateId: "t1", timestamp: new Date().toISOString() },
    { employeeId: "emp-2", type: "reported_suspicious", templateId: "t1", timestamp: new Date().toISOString() },
  ],
};
r = await fetch(base + "/api/campaigns", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(campaign) });
j = await r.json(); assert(j.ok && j.saved === 1, "save campaign");

// 3) read it back
r = await fetch(base + "/api/campaigns"); j = await r.json();
assert(Array.isArray(j) && j.length === 1, "list length");
assert(j[0].id === "camp-test-1", "campaign id persisted");
assert(j[0].employees.length === 2, "employees persisted");
assert(j[0].events.length === 3, "events persisted");

// 4) idempotency — re-POST same campaign should NOT duplicate rows
r = await fetch(base + "/api/campaigns", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify([campaign]) });
await r.json();
r = await fetch(base + "/api/campaigns"); j = await r.json();
assert(j.length === 1, "no duplicate campaign");
assert(j[0].events.length === 3, "no duplicate events after re-sync");

// 5) append a new tracked event
r = await fetch(base + `/api/campaigns/camp-test-1/events`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ employeeId: "emp-2", type: "fake_submission", templateId: "t1" }) });
j = await r.json(); assert(j.ok, "append event");
r = await fetch(base + "/api/campaigns/camp-test-1"); j = await r.json();
assert(j.events.length === 4, "event appended");

// 6) 404 for unknown
r = await fetch(base + "/api/campaigns/does-not-exist"); assert(r.status === 404, "404 unknown");

server.close();
console.log("ALL TESTS PASSED ✅");
process.exit(0);
