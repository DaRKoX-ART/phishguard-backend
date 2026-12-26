import cors from "cors";
import express, { type ErrorRequestHandler } from "express";
import helmet from "helmet";
import { auth } from "./auth.ts";
import { config } from "./config.ts";
import { one } from "./db.ts";
import { HttpError } from "./http.ts";
import { emailEnabled } from "./mailer.ts";
import { smsConfigured, smsEnabled } from "./sms.ts";
import authRoutes from "./routes/auth.ts";
import campaigns from "./routes/campaigns.ts";
import employees from "./routes/employees.ts";
import inbox from "./routes/inbox.ts";
import reports from "./routes/reports.ts";
import templates from "./routes/templates.ts";
import tracking from "./routes/tracking.ts";
import ai from "./routes/ai.ts";
import operations from "./routes/operations.ts";
import mailWebhook from "./routes/mailWebhook.ts";

export function createApp() {
  const app = express();
  app.set("trust proxy", 1);
  // The tracking pixel is loaded by mail clients from another origin.
  app.use(helmet({ crossOriginResourcePolicy: { policy: "cross-origin" } }));
  app.use(cors({ origin: config.production ? config.appUrl : true }));
  // Signature verification must receive the original bytes before any JSON parser.
  app.use('/api',mailWebhook);
  app.use("/api", ai);
  app.use(express.json({ limit: "1mb" }));

  app.get("/api/health", async (_req, res) => { await one("SELECT 1"); res.json({ status: "ok", database: "ok" }); });
  app.get("/api/config", auth("admin"), (_req, res) => {
    res.json({ emailEnabled: emailEnabled(), allowedDomains: config.allowedDomains, from: config.smtpFrom, mailProvider: config.mailProvider, organisationName: config.organisationName, smsEnabled: smsEnabled(), smsConfigured: smsConfigured(), smsMode: config.smsMode });
  });
  app.use("/api", tracking, authRoutes, employees, templates, campaigns, reports, inbox, operations);
  app.use("/api", () => { throw new HttpError(404, "Not found"); });

  const errors: ErrorRequestHandler = (error, _req, res, _next) => {
    if (res.headersSent) { res.destroy(); return; }
    const status = error.status ?? 500;
    if (status >= 500) console.error(error);
    res.status(status).json({ error: status >= 500 && !(error instanceof HttpError) ? "Server error" : error.message });
  };
  app.use(errors);
  return app;
}
