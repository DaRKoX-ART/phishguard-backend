import nodemailer from "nodemailer";
import { config } from "./config.ts";
import { HttpError } from "./http.ts";

export interface Mail { to: string; fromName: string; subject: string; html: string; idempotencyKey?: string; fromAddress?: string; provider?: string }
export interface MailReceipt { id?: string }
export type Send = (mail: Mail) => Promise<MailReceipt | void>;
export class MailDeliveryError extends HttpError {
  retryable: boolean;
  ambiguous: boolean;
  constructor(status: number, message: string, retryable: boolean, ambiguous: boolean) {
    super(status, message); this.retryable=retryable; this.ambiguous=ambiguous;
  }
}

let sendOverride: Send | undefined;
let transport: ReturnType<typeof nodemailer.createTransport> | undefined;
let nextResendSlot = 0;

export const recipientAllowed = (email: string, domains = config.allowedDomains, addresses = config.allowedEmails) =>
  addresses.includes(email.trim().toLowerCase()) || domains.includes(email.slice(email.lastIndexOf("@") + 1).toLowerCase());

export const emailEnabled = () => (config.allowedDomains.length > 0 || config.allowedEmails.length>0) && Boolean(sendOverride || (config.mailProvider === "resend" ? config.resendKey : config.smtp));

/** Lets tests capture mail instead of sending it. */
export const setSender = (send: Send | undefined) => { sendOverride = send; };

/** Convert embedded template logos to MIME inline attachments for actual email clients. */
export function inlineImages(html: string) {
  const attachments: { filename: string; content: Buffer; contentType: string; cid: string }[] = [];
  const ids = new Map<string, string>();
  let total = 0;
  const rendered = html.replace(/src=["'](data:image\/(png|jpeg|gif|webp);base64,([a-z0-9+/=\s]+))["']/gi, (_match, uri, type, base64) => {
    let cid = ids.get(uri);
    if (!cid) {
      const content = Buffer.from(base64, "base64"); total += content.length;
      if (total > 8_000_000) throw new HttpError(400, "Embedded email images exceed 8 MB");
      cid = `pg-logo-${attachments.length + 1}@phishguard`;
      ids.set(uri, cid);
      attachments.push({ filename: `logo-${attachments.length + 1}.${type}`, content, contentType: `image/${type}`, cid });
    }
    return `src="cid:${cid}"`;
  });
  return { html: rendered, attachments };
}

let httpSend: typeof fetch = (input, init) => fetch(input, init);
export const setMailHttp = (send?: typeof fetch) => { httpSend = send ?? ((input, init) => fetch(input, init)); };

async function resendRequest(path: string, body?: unknown, idempotencyKey?: string) {
  let response: Response;
  try {
    response = await httpSend(`https://api.resend.com${path}`, {
      method: body ? "POST" : "GET", signal: AbortSignal.timeout(30000),
      headers: { Authorization: `Bearer ${config.resendKey}`, "Content-Type": "application/json", ...(idempotencyKey ? { "Idempotency-Key": idempotencyKey } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
  } catch { throw new MailDeliveryError(502, "Email provider connection failed; acceptance is unknown.", true, true); }
  if (!response.ok) throw new MailDeliveryError(response.status === 429 ? 429 : response.status===403?403:502,
    response.status === 429 ? "Email provider limit reached. Try again later." : `Email provider rejected the request (HTTP ${response.status}). Check the key and verified sending domain.`,
    response.status === 429 || response.status >= 500, response.status >= 500);
  try { return await response.json(); }
  catch { throw new MailDeliveryError(502, "Email provider returned an unreadable receipt; acceptance is unknown.", true, true); }
}

function smtpTransport() {
  if (!config.smtp) throw new HttpError(503, "SMTP is not configured");
  return transport ??= nodemailer.createTransport({
    host: config.smtp.host, port: config.smtp.port, secure: config.smtp.port === 465,
    requireTLS: config.smtp.port !== 465,
    connectionTimeout: 15000, greetingTimeout: 15000, socketTimeout: 30000,
    auth: config.smtp.user ? { user: config.smtp.user, pass: config.smtp.pass } : undefined,
    pool: true, maxConnections: 5,
  });
}

export async function verifyMail() {
  if (!emailEnabled()) throw new HttpError(503, "Configure an email provider and allowed recipient domains first");
  if (config.mailProvider === "resend") {
    const domain = config.smtpFrom.split("@")[1]?.toLowerCase();
    let result:any;
    try{result=await resendRequest("/domains");}catch(error){
      if(error instanceof HttpError && error.status===403)return {provider:"Resend",connection:"not_verified",senderDomain:domain,inboxDelivery:"not_tested",note:"Domain inspection is not permitted by this key. Use the Resend dashboard to verify the domain, then send an explicit test message. No delivery has been verified."};
      throw error;
    }
    if (!result.data?.some((d: any) => d.name === domain && d.status === "verified")) {
      throw new HttpError(409, "The sender domain is not verified with the email provider yet");
    }
    return { provider: "Resend", connection: "verified", senderDomain: domain, inboxDelivery: "not_tested" };
  }
  try { await smtpTransport().verify(); }
  catch { throw new HttpError(502, "SMTP verification failed. Check host, port, credentials and the hosting provider's network restrictions."); }
  return { provider: "SMTP", connection: "verified", senderDomain: config.smtpFrom.split("@")[1], inboxDelivery: "not_tested" };
}

export async function sendMail(mail: Mail): Promise<MailReceipt | void> {
  if (!recipientAllowed(mail.to)) throw new Error("Recipient domain is not in ALLOWED_RECIPIENT_DOMAINS");
  if (sendOverride) return sendOverride(mail);
  const prepared = inlineImages(mail.html);
  if ((mail.provider ?? config.mailProvider) === "resend") {
    if (!config.resendKey) throw new HttpError(503, "The email provider API key is missing");
    // Keep the campaign worker below the provider's low-volume burst limit.
    const slot = Math.max(Date.now(), nextResendSlot);
    nextResendSlot = slot + 600;
    if (slot > Date.now()) await new Promise((resolve) => setTimeout(resolve, slot - Date.now()));
    const receipt = await resendRequest("/emails", {
      from: `${mail.fromName.replace(/[<>\r\n"]/g, "")} <${mail.fromAddress ?? config.smtpFrom}>`, to: [mail.to], subject: mail.subject,
      html: prepared.html, headers: { "X-PhishGuard-Simulation": "true" },
      attachments: prepared.attachments.map((a) => ({ filename: a.filename, content: a.content.toString("base64"), content_type: a.contentType, content_id: a.cid })),
    }, mail.idempotencyKey);
    if (typeof receipt?.id !== "string" || !receipt.id) throw new MailDeliveryError(502, "Email provider receipt has no message ID; acceptance is unknown.", true, true);
    return { id: receipt.id };
  }
  try { const receipt = await smtpTransport().sendMail({
    from: { name: mail.fromName, address: mail.fromAddress ?? config.smtpFrom },
    to: mail.to,
    subject: mail.subject,
    html: prepared.html,
    attachments: prepared.attachments,
    headers: { "X-PhishGuard-Simulation": "true" },
  });
    return { id: receipt.messageId };
  } catch { throw new MailDeliveryError(502, "SMTP acceptance is uncertain; review before retrying.", false, true); }
}
