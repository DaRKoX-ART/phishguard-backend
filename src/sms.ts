import { config } from "./config.ts";
import { HttpError } from "./http.ts";

export interface Sms { to: string; text: string }
export type SendSms = (sms: Sms) => Promise<void>;

let sendOverride: SendSms | undefined;
/** Lets tests capture SMS instead of sending it. */
export const setSmsSender = (send: SendSms | undefined) => { sendOverride = send; };

export const smsConfigured = () => config.smsFeatureEnabled && Boolean(sendOverride || config.twilio);
export const smsEnabled = () => config.smsFeatureEnabled && Boolean(sendOverride || (config.twilio && config.smsMode === "live"));
let smsHttp: typeof fetch = (input, init) => fetch(input, init);
export const setSmsHttp = (send?: typeof fetch) => { smsHttp = send ?? ((input, init) => fetch(input, init)); };

/** A phone number in a plausible international format, e.g. +15551234567. */
export const isPhone = (value: string) => /^\+[1-9]\d{6,14}$/.test(value);

export async function sendSms(sms: Sms): Promise<void> {
  if (!config.smsFeatureEnabled) throw new HttpError(503, "SMS is disabled for this deployment");
  if (!isPhone(sms.to)) throw new Error("Not a valid international phone number");
  if (sendOverride) return sendOverride(sms);
  if (config.smsMode === "trial") throw new HttpError(409, "Twilio trial permits provider templates only. Upgrade Twilio and configure a dedicated sender before sending custom campaign SMS.");
  await requestSms(sms);
}

export async function sendSmsVerification(to: string) {
  if (!config.smsFeatureEnabled) throw new HttpError(503, "SMS is disabled for this deployment");
  if (config.smsMode === "trial" && !sendOverride) {
    return { ...await requestSms({ to, text: "sms_internal_alerts" }), contentMode: "provider_trial_template" };
  }
  await sendSms({ to, text: "PhishGuard delivery verification requested by your administrator. This is a test; no action or password is required." });
  return { contentMode: "verification_message" };
}

async function requestSms(sms: Sms) {
  if (!isPhone(sms.to)) throw new HttpError(400, "Not a valid international phone number");
  if (!config.twilio) throw new Error("SMS is not configured");
  const auth = Buffer.from(`${config.twilio.sid}:${config.twilio.token}`).toString("base64");
  const res = await smsHttp(`https://api.twilio.com/2010-04-01/Accounts/${config.twilio.sid}/Messages.json`, {
    method: "POST",
    signal: AbortSignal.timeout(30000),
    headers: { Authorization: `Basic ${auth}`, "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ To: sms.to, From: config.twilio.from, Body: sms.text }),
  }).catch(() => { throw new HttpError(502, "Could not reach the SMS provider. Check connectivity and try again."); });
  if (!res.ok) {
    throw new HttpError(res.status === 429 ? 429 : 502, `SMS provider rejected the request (HTTP ${res.status}). Check the sender, credentials and recipient permissions.`);
  }
  const receipt = await res.json();
  return { messageId: receipt.sid as string, providerStatus: receipt.status as string };
}
