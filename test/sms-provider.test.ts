import assert from "node:assert/strict";
import { test, after } from "node:test";
process.env.NODE_ENV = "test";
const { config } = await import("../src/config.ts");
const { sendSms, sendSmsVerification, smsConfigured, smsEnabled, setSmsHttp } = await import("../src/sms.ts");
const original = { twilio: config.twilio, smsMode: config.smsMode, smsFeatureEnabled: config.smsFeatureEnabled };
after(() => { Object.assign(config, original); setSmsHttp(); });
test("Twilio trial blocks custom campaigns and sends only the provider verification template", async () => {
  config.twilio = { sid: "ACtest", token: "private-test-token", from: "+15551234567" };
  config.smsMode = "trial";
  let requests = 0;
  setSmsHttp(async (_url, init) => {
    requests++;
    const body = init!.body as URLSearchParams;
    assert.equal(body.get("Body"), "sms_internal_alerts");
    assert.equal(body.get("To"), "+15551234568");
    assert.equal(body.get("From"), "+15551234567");
    return Response.json({ sid: "SMtest", status: "queued" });
  });
  assert.equal(smsConfigured(), true);
  assert.equal(smsEnabled(), false);
  await assert.rejects(() => sendSms({ to: "+15551234568", text: "Personal campaign link" }), /trial permits provider templates only/);
  assert.equal(requests, 0);
  const receipt = await sendSmsVerification("+15551234568");
  assert.equal(requests, 1);
  assert.equal(receipt.contentMode, "provider_trial_template");
  assert.equal("messageId" in receipt && receipt.messageId, "SMtest");
  assert.equal("providerStatus" in receipt && receipt.providerStatus, "queued");
});
test("live SMS preserves the actual personal content and sanitises provider errors", async () => {
  config.smsMode = "live";
  assert.equal(smsEnabled(), true);
  setSmsHttp(async (_url, init) => {
    assert.equal((init!.body as URLSearchParams).get("Body"), "Hello Lina https://training.example/l/own-token");
    return Response.json({ sid: "SMlive", status: "queued" });
  });
  await sendSms({ to: "+15551234568", text: "Hello Lina https://training.example/l/own-token" });
  setSmsHttp(async () => Response.json({ message: "private provider details" }, { status: 400 }));
  await assert.rejects(() => sendSmsVerification("+15551234568"), e => e instanceof Error && !e.message.includes("private provider details") && e.message.includes("HTTP 400"));
});
test("disabled SMS blocks both campaigns and verification before any provider request", async () => {
  config.smsFeatureEnabled = false;
  let called = false;
  setSmsHttp(async () => { called = true; throw new Error("Unexpected provider request"); });
  assert.equal(smsConfigured(), false);
  assert.equal(smsEnabled(), false);
  await assert.rejects(() => sendSms({ to: "+15551234568", text: "Test" }), /SMS is disabled/);
  await assert.rejects(() => sendSmsVerification("+15551234568"), /SMS is disabled/);
  assert.equal(called, false);
});
