import assert from "node:assert/strict";
import { before, after, test } from "node:test";
import type { AddressInfo } from "node:net";
process.env.DATABASE_URL = ""; process.env.NODE_ENV = "test";
const { config } = await import("../src/config.ts");
const { initDb, query } = await import("../src/db.ts");
const { createApp } = await import("../src/app.ts");
const { signToken } = await import("../src/auth.ts");
const { setSmsSender } = await import("../src/sms.ts");
let db: Awaited<ReturnType<typeof initDb>>;
let server: ReturnType<ReturnType<typeof createApp>["listen"]>;
let base: string; let admin: string; let hr: string;
const sent: {to:string; text:string}[] = [];
before(async () => {
  db = await initDb("memory://");
  await query("INSERT INTO users (name,email,password_hash,role) VALUES ('Admin','admin@company.demo','unused','admin'),('HR','hr@company.demo','unused','hr')");
  await query("INSERT INTO employees (name,email,phone,sms_consent) VALUES ('Consenting','yes@company.demo','+15551234567',true),('No consent','no@company.demo','+15551234568',false)");
  admin = signToken(1); hr = signToken(2);
  setSmsSender(async sms => { sent.push(sms); });
  server = createApp().listen(0);
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
});
after(async () => { setSmsSender(undefined); server.close(); await db.close(); });
const call = async (path:string, token?:string, body?:unknown) => {
  const response = await fetch(base+path, {method:body ? "POST":"GET", headers:{"Content-Type":"application/json",...(token?{Authorization:`Bearer ${token}`}:{})},...(body?{body:JSON.stringify(body)}:{})});
  return {status:response.status, body:await response.json()};
};
test("SMS verification requires an admin and stored per-employee consent", async () => {
  assert.equal((await call("/sms/test", undefined, {employeeId:1})).status,401);
  assert.equal((await call("/sms/test", hr, {employeeId:1})).status,403);
  assert.equal((await call("/sms/test", admin, {employeeId:999})).status,404);
  assert.equal((await call("/sms/test", admin, {employeeId:2})).status,400);
  assert.equal(sent.length,0);
  const result=await call("/sms/test", admin, {employeeId:1});
  assert.equal(result.status,200);
  assert.equal(result.body.status,"accepted_by_provider");
  assert.equal(result.body.handsetDelivery,"requires_recipient_confirmation");
  assert.equal(sent.length,1);
  assert.equal(sent[0].to,"+15551234567");
  assert.match(sent[0].text,/delivery verification/);
  await query("UPDATE employees SET sms_consent = false WHERE id = 1");
  assert.equal((await call("/sms/test", admin, {employeeId:1})).status,400);
  assert.equal(sent.length,1);
});
test("exact allowed inboxes satisfy recipient readiness without allowing their whole domain", async () => {
  const oldDomains=config.allowedDomains, oldEmails=config.allowedEmails;
  try {
    config.allowedDomains=[]; config.allowedEmails=["test@example.com"];
    const result=await call("/operations/readiness",admin);
    assert.equal(result.body.checks.find((c:any)=>c.key==="recipient_domains").ready,true);
    assert.equal(result.body.checks.find((c:any)=>c.key==="recipient_domains").detail,"test@example.com");
  } finally {config.allowedDomains=oldDomains; config.allowedEmails=oldEmails;}
});
