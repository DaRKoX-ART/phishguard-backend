import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import type { AddressInfo } from "node:net";
process.env.DATABASE_URL = ""; process.env.NODE_ENV = "test";
const { config } = await import("../src/config.ts");
const { initDb, query } = await import("../src/db.ts");
const { createApp } = await import("../src/app.ts");
const { signToken } = await import("../src/auth.ts");
const { inlineImages, sendMail, setMailHttp, verifyMail } = await import("../src/mailer.ts");
let db: Awaited<ReturnType<typeof initDb>>;
let server: ReturnType<ReturnType<typeof createApp>["listen"]>;
let base: string; let admin: string; let hr: string;
const original = { mailProvider: config.mailProvider, resendKey: config.resendKey, smtpFrom: config.smtpFrom, allowedDomains: config.allowedDomains };
before(async () => {
  db = await initDb("memory://");
  await query("INSERT INTO users (name,email,password_hash,role) VALUES ('Admin','admin@company.demo','unused','admin'),('HR','hr@company.demo','unused','hr')");
  admin = signToken(1); hr = signToken(2);
  config.mailProvider = "resend"; config.resendKey = "test-key"; config.smtpFrom = "training@company.demo"; config.allowedDomains = ["company.demo"];
  server = createApp().listen(0); base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
});
after(async () => { Object.assign(config, original); setMailHttp(); server.close(); await db.close(); });
const call = async (path: string, token?: string, body?: unknown) => {
  const r = await fetch(base + path, { method: body ? "POST" : "GET", headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
  return { status: r.status, body: await r.json() };
};
test("embedded logos become deduplicated inline MIME attachments", () => {
  const image = 'data:image/png;base64,aGVsbG8=';
  const result = inlineImages(`<img src="${image}"><img src='${image}'>`);
  assert.equal(result.attachments.length, 1);
  assert.equal(result.attachments[0].content.toString(), "hello");
  assert.equal(result.html.match(/cid:pg-logo-1/g)?.length, 2);
});
test("Resend receives the configured sender, inline attachments and the original personal link", async () => {
  let sent = false;
  setMailHttp(async (url, init) => {
    assert.equal(url, "https://api.resend.com/emails");
    const data = JSON.parse(init!.body as string);
    assert.ok(data.from.includes("training@company.demo"));
    assert.deepEqual(data.to, ["employee@company.demo"]);
    assert.ok(data.html.includes("https://training.demo/l/personal"));
    assert.equal(data.attachments[0].content_id, "pg-logo-1@phishguard");
    assert.ok(!data.html.includes("base64"));
    sent = true; return Response.json({ id: "provider-id" });
  });
  await sendMail({ to: "employee@company.demo", fromName: "IT", subject: "Test", html: '<img src="data:image/png;base64,aGVsbG8="><a href="https://training.demo/l/personal">Open</a>' });
  assert.ok(sent);
  await assert.rejects(() => sendMail({ to: "outside@other.demo", fromName: "IT", subject: "Test", html: "Hello" }), /not in ALLOWED/);
});
test("provider verification requires the actual sender domain to be verified", async () => {
  setMailHttp(async () => Response.json({ data: [{ name: "company.demo", status: "verified" }] }));
  assert.equal((await verifyMail()).connection, "verified");
  setMailHttp(async () => Response.json({ data: [{ name: "company.demo", status: "pending" }] }));
  await assert.rejects(verifyMail, /not verified/);
});

test("sending-only keys do not claim successful domain verification",async()=>{
 setMailHttp(async()=>Response.json({message:"restricted"},{status:403}));
 const result=await verifyMail();assert.equal(result.connection,"not_verified");assert.equal(result.inboxDelivery,"not_tested");
});
test("readiness and email controls are admin-only and never return credentials", async () => {
  assert.equal((await call("/operations/readiness")).status, 401);
  assert.equal((await call("/operations/readiness", hr)).status, 403);
  assert.equal((await call("/mail/verify", hr, {})).status, 403);
  const ready = await call("/operations/readiness", admin);
  assert.equal(ready.status, 200);
  assert.equal(ready.body.status, "needs_setup");
  assert.ok(!JSON.stringify(ready.body).includes("test-key"));
  const health = await call("/health"); assert.equal(health.body.database, "ok");
});
test("email test reports provider acceptance without claiming inbox delivery", async () => {
  setMailHttp(async () => Response.json({ id: "provider-id" }));
  const result = await call("/mail/test", admin, { to: "admin@company.demo" });
  assert.equal(result.status, 200);
  assert.equal(result.body.status, "accepted_by_provider");
  assert.equal(result.body.inboxDelivery, "requires_recipient_confirmation");
  assert.equal((await call("/mail/test", admin, { to: "outsider@other.demo" })).status, 400);
});
