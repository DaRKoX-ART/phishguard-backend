import { randomBytes } from "node:crypto";
import { existsSync } from "node:fs";

// Tests must not inherit local provider credentials or deployment feature flags.
if (process.env.NODE_ENV !== "test" && existsSync(".env")) process.loadEnvFile(".env");
const env = process.env;
const production = env.NODE_ENV === "production";
const aiProvider = env.AI_PROVIDER === "gemini" || (!env.AI_PROVIDER && Boolean(env.GEMINI_API_KEY)) ? "gemini" : "openai";

if (production && (!env.JWT_SECRET || env.JWT_SECRET.length < 32 || !env.DATABASE_URL)) {
  throw new Error("Production requires JWT_SECRET (32+ chars) and DATABASE_URL");
}

export const config = {
  production,
  aiProvider,
  aiKey: (aiProvider === "gemini" ? env.GEMINI_API_KEY : env.OPENAI_API_KEY) || "",
  aiModel: env.AI_MODEL || (aiProvider === "openai" ? env.OPENAI_MODEL : undefined) || (aiProvider === "gemini" ? "gemini-3.5-flash-lite" : "gpt-6.3-astra"),
  port: Number(env.PORT ?? 4000),
  jwtSecret: env.JWT_SECRET || randomBytes(32).toString("hex"),
  databaseUrl: env.DATABASE_URL,
  databaseSchema: env.DATABASE_SCHEMA || (production ? "phishguard_v2" : "public"),
  mailProvider: env.MAIL_PROVIDER || (env.RESEND_API_KEY ? "resend" : "smtp"),
  resendKey: env.RESEND_API_KEY || "",
  resendWebhookSecret: env.RESEND_WEBHOOK_SECRET || "",
  allowedEmails:(env.ALLOWED_RECIPIENT_EMAILS||"").split(",").map(v=>v.trim().toLowerCase()).filter(Boolean),
  organisationName: env.ORGANISATION_NAME || "PhishGuard",
  dataDir: env.DATA_DIR ?? "./data",
  appUrl: (env.APP_URL || "http://localhost:5173").replace(/\/$/, ""),
  apiUrl: (env.API_URL || env.RENDER_EXTERNAL_URL || "http://localhost:4000").replace(/\/$/, ""),
  adminEmail: env.ADMIN_EMAIL?.toLowerCase(),
  adminPassword: env.ADMIN_PASSWORD,
  smtp: env.SMTP_HOST
    ? { host: env.SMTP_HOST, port: Number(env.SMTP_PORT || 587), user: env.SMTP_USER, pass: env.SMTP_PASS }
    : null,
  smtpFrom: env.SMTP_FROM || "training@phishguard.local",
  allowedDomains: (env.ALLOWED_RECIPIENT_DOMAINS ?? "")
    .split(",")
    .map((d) => d.trim().toLowerCase())
    .filter(Boolean),
  smsFeatureEnabled: env.SMS_ENABLED !== "false",
  smsMode: env.TWILIO_MODE === "trial" ? "trial" : "live",
  twilio: env.TWILIO_ACCOUNT_SID && env.TWILIO_AUTH_TOKEN && env.TWILIO_FROM_NUMBER
    ? { sid: env.TWILIO_ACCOUNT_SID, token: env.TWILIO_AUTH_TOKEN, from: env.TWILIO_FROM_NUMBER }
    : null,
  // How long to wait after a message is sent, with no click, before the automatic awareness reminder goes out.
  reminderAfterSeconds: Number(env.REMINDER_AFTER_HOURS ?? 48) * 3600,
};
