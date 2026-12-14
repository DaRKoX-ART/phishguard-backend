import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";
import { auth } from "../auth.ts";
import { config } from "../config.ts";
import { one } from "../db.ts";
import { HttpError, parse } from "../http.ts";
import { emailEnabled, recipientAllowed, sendMail, verifyMail } from "../mailer.ts";
import {smsEnabled} from "../sms.ts";

const router = Router();
router.use(["/operations", "/mail"], auth("admin"));
router.get("/operations/readiness", async (_req, res) => {
  await one("SELECT 1");
  const checks = [
    { key: "database", ready: true, detail: config.databaseUrl ? "PostgreSQL" : "Local PGlite; use external PostgreSQL for hosted persistence" },
    { key: "persistent_database", ready: Boolean(config.databaseUrl), detail: "External PostgreSQL required for Render hosting" },
    { key: "public_website", ready: config.appUrl.startsWith("https://"), detail: config.appUrl },
    { key: "public_api", ready: config.apiUrl.startsWith("https://"), detail: config.apiUrl },
    { key: "mail_provider", ready: Boolean(config.mailProvider === "resend" ? config.resendKey : config.smtp), detail: config.mailProvider },
    { key: "sms_provider", ready: smsEnabled(), detail: "Twilio; account, sender and recipient permissions must be verified" },
    { key: "recipient_domains", ready: config.allowedDomains.length > 0, detail: config.allowedDomains.join(", ") || "Not configured" },
    { key: "sender", ready: /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(config.smtpFrom) && !config.smtpFrom.endsWith(".local"), detail: config.smtpFrom },
    { key: "ai", ready: Boolean(config.aiKey), detail: `${config.aiProvider} / ${config.aiModel}; configuration only` },
  ];
  res.json({ status: checks.every((c) => c.ready) ? "configured" : "needs_setup", checks,
    note: "Configuration checks do not prove email inbox delivery, continuous availability, or completed acceptance testing." });
});
const limit = rateLimit({ windowMs: 60_000, limit: 5, keyGenerator: (_req, res) => String(res.locals.user.id), message: { error: "Please wait a minute before another email check." } });
router.post("/mail/verify", limit, async (_req, res) => res.json(await verifyMail()));
router.post("/mail/test", limit, async (req, res) => {
  const { to } = parse(z.object({ to: z.email().max(200) }), req.body);
  if (!emailEnabled()) throw new HttpError(503, "Email is not configured");
  if (!recipientAllowed(to)) throw new HttpError(400, "The test recipient is outside the allowed domains");
  await sendMail({ to, fromName: "PhishGuard", subject: "PhishGuard — delivery verification",
    html: "<h2>PhishGuard email verification</h2><p>This is a delivery test requested by your administrator, not a phishing simulation.</p><p>If you can read this message, confirm receipt in the project acceptance checklist.</p>" });
  res.json({ status: "accepted_by_provider", to, inboxDelivery: "requires_recipient_confirmation" });
});
export default router;
