// Integration tests: the real API against an in-memory PostgreSQL, with email captured instead of sent.
import assert from "node:assert/strict";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { after, before, test } from "node:test";

process.env.ALLOWED_RECIPIENT_DOMAINS = "company.demo";
process.env.DATABASE_URL = "";
process.env.NODE_ENV = "test";

const { createApp } = await import("../src/app.ts");
const { hashPassword } = await import("../src/auth.ts");
const { initDb, query } = await import("../src/db.ts");
const { runDueCampaigns, sendReminders } = await import("../src/delivery.ts");
const { setSender } = await import("../src/mailer.ts");
const { setSmsSender } = await import("../src/sms.ts");
const { seedTemplates } = await import("../src/seed.ts");

let server: Server;
let base: string;
let db: Awaited<ReturnType<typeof initDb>>;
let admin: string;
let templateId: number;
let employeeIds: number[];
const outbox: { to: string; html: string }[] = [];
const smsOutbox: { to: string; text: string }[] = [];

async function call(method: string, path: string, token?: string, body?: unknown) {
  const res = await fetch(base + path, {
    method,
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  const isJson = res.headers.get("content-type")?.includes("json");
  return { status: res.status, body: isJson ? JSON.parse(text) : text };
}

const login = async (email: string, password: string) => (await call("POST", "/auth/login", undefined, { email, password })).body.token as string;

before(async () => {
  db = await initDb("memory://");
  await seedTemplates();
  // Dedicated multilingual fixture; production seeds now contain only the uploaded archive.
  for (const language of ["en", "ar"]) {
    await query(`INSERT INTO templates (scenario,language,name,subject,sender_name,sender_email,body_html,sms_text,landing_title)
      VALUES ('password-expiry',$1,'Test password reminder','Hello {{.FirstName}}','IT','it@company.demo',$2,'Hello {{.FirstName}} {{link}}','Sign in')`,
      [language, '<p>Hello {{.FirstName}} {{.LastName}} — {{.Email}} — {{company_name}}</p><a href="{{link}}">Open</a>']);
  }
  await query("INSERT INTO users (email, name, password_hash, role) VALUES ('boss@company.demo','Boss',$1,'admin')", [await hashPassword("test-password-1")]);
  setSender(async (mail) => { outbox.push(mail); });
  setSmsSender(async (sms) => { smsOutbox.push(sms); });
  server = createApp().listen(0);
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
  admin = await login("boss@company.demo", "test-password-1");
  const imported = await call("POST", "/employees/import", admin, {
    rows: [
      { name: "Lina", email: "lina@company.demo", department: "Engineering", language: "ar" },
      { name: "Omar", email: "omar@company.demo", department: "Finance", language: "en" },
      { name: "Bad row", email: "not-an-email" },
    ],
  });
  assert.equal(imported.body.imported, 2);
  assert.equal(imported.body.errors.length, 1);
  employeeIds = (await call("GET", "/employees", admin)).body.map((e: any) => e.id);
  templateId = (await call("GET", "/templates", admin)).body.find((t: any) => t.scenario === "password-expiry" && t.language === "en").id;
});

after(async () => {
  server.close();
  await db.close();
});

const newCampaign = (extra: object = {}) =>
  call("POST", "/campaigns", admin, { name: "Test", template_id: templateId, delivery: "inbox", employee_ids: employeeIds, ...extra });

test("management routes need a token and the right role", async () => {
  assert.equal((await call("GET", "/campaigns")).status, 401);
  assert.equal((await call("GET", "/campaigns", "not-a-token")).status, 401);

  await call("POST", "/users", admin, { name: "HR", email: "hr@company.demo", password: "hr-password-1", role: "hr" });
  await call("POST", "/users", admin, { name: "Omar", email: "omar@company.demo", password: "emp-password-1", role: "employee" });
  const hr = await login("hr@company.demo", "hr-password-1");
  const employee = await login("omar@company.demo", "emp-password-1");

  assert.equal((await call("GET", "/reports", hr)).status, 200);
  assert.equal((await call("POST", "/campaigns", hr, {})).status, 403);
  assert.equal((await call("GET", "/users", hr)).status, 403);
  assert.equal((await call("GET", "/reports", employee)).status, 403);
  assert.equal((await call("GET", "/inbox", employee)).status, 200);
});

test("wrong password is rejected", async () => {
  assert.equal((await call("POST", "/auth/login", undefined, { email: "boss@company.demo", password: "nope" })).status, 401);
});

test("report and CSV endpoints reject reversed date ranges", async () => {
  for (const path of ["/reports", "/reports/export.csv"]) {
    assert.equal((await call("GET", `${path}?from=2026-12-31&to=2026-01-01`, admin)).status, 400);
    assert.equal((await call("GET", `${path}?from=2026-01-01&to=2026-01-01`, admin)).status, 200);
  }
});

test("multibyte passwords exceeding bcrypt's byte limit are rejected before hashing", async () => {
  const result = await call("POST", "/users", admin, {
    name: "Synthetic", email: "unicode@example.test", password: "א".repeat(37), role: "hr",
  });
  assert.equal(result.status, 400);
  assert.match(result.body.error, /72 UTF-8 bytes/);
  assert.equal((await call("POST", "/auth/password", admin, { current: "test-password-1", next: "א".repeat(37) })).status, 400);
});

test("campaign preview personalises the chosen employee without tracking an interaction", async () => {
  const result = await call("POST", `/templates/${templateId}/preview`, admin, { employee_id: employeeIds[0] });
  assert.equal(result.status, 200);
  assert.ok(result.body.html.includes("Lina") && result.body.html.includes("lina@company.demo"));
  assert.ok(!result.body.html.includes("{{"));
  assert.equal((await call("POST", `/templates/${templateId}/preview`, admin, { employee_id: 999999 })).status, 404);
  assert.equal((await newCampaign({ employee_ids: [employeeIds[0], 999999] })).status, 400);
});

test("full flow: launch, open, click, submit, educate, report", async () => {
  const campaign = (await newCampaign()).body;
  const draft = (await call("GET", `/campaigns/${campaign.id}`, admin)).body;
  assert.equal((await call("GET", `/t/${draft.recipients[0].token}`)).status, 404, "link is inactive before launch");

  const launched = (await call("POST", `/campaigns/${campaign.id}/launch`, admin)).body;
  assert.equal(launched.sent, 2);
  assert.equal((await call("POST", `/campaigns/${campaign.id}/launch`, admin)).status, 409);

  const [lina, omar] = (await call("GET", `/campaigns/${campaign.id}`, admin)).body.recipients;
  assert.equal((await call("GET", `/t/${lina.token}`)).body.language, "ar", "recipient gets their own language");
  assert.equal((await call("GET", `/t/${lina.token}`)).body.subject,"Hello Lina","awareness page uses the recipient's name rather than the raw placeholder");
  assert.equal((await call("GET", `/t/${omar.token}`)).body.subject,"Hello Omar");
  assert.ok(!Object.hasOwn((await call("GET", `/t/${lina.token}`)).body,"employee_email"));
  assert.equal((await call("POST", `/t/${lina.token}/submit`, undefined, { password: "must-not-be-stored" })).status, 204);
  await call("POST", `/t/${lina.token}/educated`);
  await call("POST", `/t/${omar.token}/report`);
  assert.equal((await call("POST", `/t/${lina.token}/nonsense`)).status, 404);

  const report = (await call("GET", `/reports?campaign=${campaign.id}`, admin)).body;
  const { sent, opened, clicked, submitted, educated, reported } = report.totals;
  assert.deepEqual([sent, opened, clicked, submitted, educated, reported], [2, 2, 1, 1, 1, 1]);
  assert.equal(report.risky[0].name, "Lina");
  assert.equal((await call("GET", `/reports?campaign=${campaign.id}&department=Finance`, admin)).body.totals.clicked, 0);

  const stored = JSON.stringify(await query("SELECT * FROM recipients"));
  assert.ok(!stored.includes("must-not-be-stored"));

  const csv = (await call("GET", `/reports/export.csv?campaign=${campaign.id}`, admin)).body;
  assert.ok(csv.includes("lina@company.demo"));

  await call("POST", `/campaigns/${campaign.id}/complete`, admin);
  await call("POST", `/t/${omar.token}/click`);
  assert.equal((await call("GET", `/campaigns/${campaign.id}`, admin)).body.clicked, 1, "completed results are frozen");
});

test("email campaigns are sent with a personal link and tracking pixel", async () => {
  const campaign = (await newCampaign({ delivery: "email" })).body;
  await call("POST", `/campaigns/${campaign.id}/launch`, admin);
  await runDueCampaigns();
  for (let i = 0; i < 50 && outbox.length < 2; i++) await new Promise((r) => setTimeout(r, 20));
  assert.equal(outbox.length, 2);
  for (const mail of outbox) {
    const firstName = mail.to === "lina@company.demo" ? "Lina" : "Omar";
    assert.ok(mail.html.includes(`Hello ${firstName}`));
    assert.ok(mail.html.includes(mail.to));
    assert.ok(!mail.html.includes("{{"));
  }
  for (const employeeId of employeeIds) {
    const inbox = (await call("GET", `/inbox?employee=${employeeId}`, admin)).body;
    const message = inbox.messages.find((m: any) => m.subject === `Hello ${inbox.employee.name}`);
    assert.ok(message.html.includes(inbox.employee.email));
    assert.ok(!message.html.includes("{{"));
  }
  const token = /\/l\/([\w-]+)/.exec(outbox[0].html)![1];
  assert.ok(outbox[0].html.includes(`/api/t/${token}/pixel.gif`));
  assert.equal((await call("GET", `/t/${token}/pixel.gif`)).status, 200);
});

test("email to a domain outside the allow list is refused", async () => {
  const outsider = (await call("POST", "/employees", admin, { name: "Out", email: "someone@gmail.com" })).body;
  const res = await newCampaign({ delivery: "email", employee_ids: [outsider.id] });
  assert.equal(res.status, 400);
  assert.match(res.body.error, /outside the allowed domains/);
});

test("a scheduled campaign launches when it is due", async () => {
  const campaign = (await newCampaign({ scheduled_at: new Date(Date.now() - 1000).toISOString() })).body;
  assert.equal(campaign.status, "scheduled");
  await runDueCampaigns();
  const after = (await call("GET", `/campaigns/${campaign.id}`, admin)).body;
  assert.equal(after.status, "running");
  assert.equal(after.sent, 2);
});

test("SMS requires explicit per-employee consent, never bulk", async () => {
  const noPhone = (await call("POST", "/employees", admin, { name: "No Phone", email: "nophone@company.demo" })).body;
  assert.equal((await call("POST", `/employees/${noPhone.id}/sms-consent`, admin, { consent: true })).status, 400, "cannot consent without a phone number");

  const withPhone = (await call("POST", "/employees", admin, { name: "Has Phone", email: "hasphone@company.demo", phone: "+15551234567" })).body;
  assert.equal(withPhone.sms_consent, false, "consent is never set as a side effect of creating/importing an employee");

  const blocked = await newCampaign({ delivery: "sms", employee_ids: [withPhone.id] });
  assert.equal(blocked.status, 400);
  assert.match(blocked.body.error, /sms consent/i);

  const consented = (await call("POST", `/employees/${withPhone.id}/sms-consent`, admin, { consent: true })).body;
  assert.equal(consented.sms_consent, true);

  const smsTemplateId = (await call("GET", "/templates", admin)).body.find((t: any) => t.scenario === "password-expiry" && t.language === "en").id;
  const noText = await call("POST", "/templates", admin, {
    scenario: "no-sms-text", language: "en", name: "No SMS", difficulty: "easy", subject: "s", sender_name: "s", sender_email: "s@x.demo",
    body_html: '<a href="{{link}}">go</a>', landing_title: "t", landing_fields: [], red_flags: [],
  });
  assert.equal((await newCampaign({ delivery: "sms", employee_ids: [withPhone.id], template_id: noText.body.id })).status, 400);

  const campaign = (await newCampaign({ delivery: "sms", employee_ids: [withPhone.id], template_id: smsTemplateId })).body;
  await call("POST", `/campaigns/${campaign.id}/launch`, admin);
  await runDueCampaigns();
  for (let i = 0; i < 50 && smsOutbox.length < 1; i++) await new Promise((r) => setTimeout(r, 20));
  assert.equal(smsOutbox.length, 1);
  assert.equal(smsOutbox[0].to, "+15551234567");
  assert.match(smsOutbox[0].text, /\/l\//);
  assert.ok(!smsOutbox[0].text.includes("{{"), "placeholders are all filled in");
});

test("an awareness reminder is sent once to anyone who never clicked, never to those who did", async () => {
  await sendReminders(0); // clears out any already-due reminders left over from earlier tests, for a clean baseline

  const campaign = (await newCampaign({ delivery: "email" })).body;
  await call("POST", `/campaigns/${campaign.id}/launch`, admin);
  await runDueCampaigns();
  for (let i = 0; i < 50 && outbox.length < 2; i++) await new Promise((r) => setTimeout(r, 20));
  const before = outbox.length;

  const [lina, omar] = (await call("GET", `/campaigns/${campaign.id}`, admin)).body.recipients;
  await call("POST", `/t/${omar.token}/click`); // omar clicked: must never get the reminder

  const sent = await sendReminders(0); // afterSeconds=0: due immediately, for the test
  assert.equal(sent, 1, "only the recipient who did not click is due a reminder");
  assert.equal(outbox.length, before + 1);
  assert.match(outbox[outbox.length - 1].html, new RegExp(`/a/${lina.token}`));
  assert.equal(outbox[outbox.length - 1].to, "lina@company.demo");

  assert.equal(await sendReminders(0), 0, "the same recipient is never reminded twice");
});

test("reports measure whether an employee's click rate improves across campaigns over time", async () => {
  const imp1 = (await call("POST", "/employees", admin, { name: "Imp One", email: "imp1@company.demo", department: "ImpTest" })).body;
  const imp2 = (await call("POST", "/employees", admin, { name: "Imp Two", email: "imp2@company.demo", department: "ImpTest" })).body;

  // imp1 clicks the first two campaigns, then stops (improving). imp2 is the opposite (worsening).
  const clickPattern = [[true, false], [true, false], [false, true], [false, true]];
  for (const [imp1Clicks, imp2Clicks] of clickPattern) {
    const campaign = (await newCampaign({ employee_ids: [imp1.id, imp2.id] })).body;
    await call("POST", `/campaigns/${campaign.id}/launch`, admin);
    const detail = (await call("GET", `/campaigns/${campaign.id}`, admin)).body;
    const r1 = detail.recipients.find((r: any) => r.employee_id === imp1.id);
    const r2 = detail.recipients.find((r: any) => r.employee_id === imp2.id);
    if (imp1Clicks) await call("POST", `/t/${r1.token}/click`);
    if (imp2Clicks) await call("POST", `/t/${r2.token}/click`);
    await new Promise((r) => setTimeout(r, 10)); // keeps launched_at strictly increasing between campaigns
  }

  const { improvement } = (await call("GET", "/reports?department=ImpTest", admin)).body;
  assert.equal(improvement.mostImproved[0].name, "Imp One");
  assert.deepEqual([improvement.mostImproved[0].earlyRate, improvement.mostImproved[0].lateRate], [100, 0]);
  assert.equal(improvement.worsening[0].name, "Imp Two");
  assert.deepEqual([improvement.worsening[0].earlyRate, improvement.worsening[0].lateRate], [0, 100]);
});

test("templates can be edited, are cleaned, and are protected while in use", async () => {
  const all = (await call("GET", "/templates", admin)).body;
  const source = all.find((t: any) => t.id === templateId);
  const created = await call("POST", "/templates", admin, { ...source, scenario: "custom-one", body_html: '<script>x</script><a href="{{link}}">go</a>' });
  assert.equal(created.status, 201);
  assert.ok(!created.body.body_html.includes("script"));
  assert.equal((await call("PUT", `/templates/${created.body.id}`, admin, { ...created.body, body_html: "no link" })).status, 400);
  assert.equal((await call("DELETE", `/templates/${created.body.id}`, admin)).status, 204);
  assert.equal((await call("DELETE", `/templates/${templateId}`, admin)).status, 409);
  assert.equal((await call("PUT", `/templates/${templateId}`, admin, { ...source, name: "Changed history" })).status, 409);
  const duplicate = await call("POST", "/templates", admin, { ...source, scenario: "editable-copy" });
  assert.equal(duplicate.status, 201);
  assert.equal((await call("PUT", `/templates/${duplicate.body.id}`, admin, { ...duplicate.body, name: "Editable copy" })).status, 200);
});

test("password changes revoke every old session while leaving other users signed in", async () => {
  const email = "session-test@company.demo";
  await call("POST", "/users", admin, { name: "Session test", email, password: "old-password-123", role: "hr" });
  const first = await login(email, "old-password-123");
  const second = await login(email, "old-password-123");
  assert.equal((await call("POST", "/auth/password", first, { current: "old-password-123", next: "new-password-456" })).status, 204);
  for (const token of [first, second]) assert.equal((await call("GET", "/auth/me", token)).status, 401);
  assert.equal((await call("POST", "/auth/login", undefined, { email, password: "old-password-123" })).status, 401);
  const fresh = await login(email, "new-password-456");
  assert.equal((await call("GET", "/auth/me", fresh)).status, 200);
  assert.equal((await call("GET", "/auth/me", admin)).status, 200);
});

test("employee deletion preserves referenced campaign history", async () => {
  assert.equal((await call("DELETE", `/employees/${employeeIds[0]}`, admin)).status, 409);
  assert.ok((await call("GET", "/employees", admin)).body.some((e: any) => e.id === employeeIds[0]));
  const unused = (await call("POST", "/employees", admin, { name: "Unused", email: "unused@company.demo" })).body;
  assert.equal((await call("DELETE", `/employees/${unused.id}`, admin)).status, 204);
});

test('sessions older than thirty minutes are rejected even if a legacy token has a longer expiry',async()=>{
  const {default:jwt}=await import('jsonwebtoken');const {config}=await import('../src/config.ts');
  const [{id}]=await query("SELECT id FROM users WHERE email='boss@company.demo'");
  const old=jwt.sign({sub:String(id),av:0,iat:Math.floor(Date.now()/1000)-31*60},config.jwtSecret,{expiresIn:'8h'});
  assert.equal((await call('GET','/auth/me',old)).status,401);
  assert.equal((await call('GET','/auth/me',admin)).status,200);
});
