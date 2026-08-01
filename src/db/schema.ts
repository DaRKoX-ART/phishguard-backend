import { pgTable, text, timestamp, serial, integer } from "drizzle-orm/pg-core";

// A campaign = one phishing-simulation report
export const campaigns = pgTable("campaigns", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  department: text("department"),
  language: text("language"),
  description: text("description"),
  templateId: text("template_id"),
  status: text("status").default("active"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow(),
});

export const employees = pgTable("employees", {
  id: text("id").primaryKey(),
  campaignId: text("campaign_id").notNull(),
  name: text("name").notNull(),
  email: text("email"),
  department: text("department"),
  language: text("language"),
  role: text("role"),
});

// Tracked events = the actual report data (opens, clicks, submissions, ...)
export const events = pgTable("events", {
  id: serial("id").primaryKey(),
  campaignId: text("campaign_id").notNull(),
  employeeId: text("employee_id"),
  type: text("type").notNull(),
  templateId: text("template_id"),
  timestamp: timestamp("timestamp", { withTimezone: true }).defaultNow(),
});
