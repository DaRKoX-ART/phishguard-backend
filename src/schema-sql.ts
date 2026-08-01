// Raw DDL run on startup so tables exist without a separate migration step.
// Valid PostgreSQL — works on Neon, Render, Supabase, local Postgres, and PGlite.
export const CREATE_SQL = `
CREATE TABLE IF NOT EXISTS campaigns (
  id           text PRIMARY KEY,
  name         text NOT NULL,
  department   text,
  language     text,
  description  text,
  template_id  text,
  status       text DEFAULT 'active',
  created_at   timestamptz DEFAULT now()
);
CREATE TABLE IF NOT EXISTS employees (
  id           text PRIMARY KEY,
  campaign_id  text NOT NULL,
  name         text NOT NULL,
  email        text,
  department   text,
  language     text,
  role         text
);
CREATE TABLE IF NOT EXISTS events (
  id           serial PRIMARY KEY,
  campaign_id  text NOT NULL,
  employee_id  text,
  type         text NOT NULL,
  template_id  text,
  timestamp    timestamptz DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_employees_campaign ON employees(campaign_id);
CREATE INDEX IF NOT EXISTS idx_events_campaign ON events(campaign_id);
`;
