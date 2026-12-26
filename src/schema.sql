CREATE TABLE IF NOT EXISTS employees (
  id SERIAL PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  department TEXT NOT NULL DEFAULT 'General',
  language TEXT NOT NULL DEFAULT 'en' CHECK (language IN ('en','ar','he')),
  job_title TEXT NOT NULL DEFAULT '',
  phone TEXT,
  -- Set only through POST /employees/:id/sms-consent, never through CSV import or the main employee form,
  -- so SMS can never be sent to someone who has not explicitly agreed to it.
  sms_consent BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('admin','hr','employee')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS templates (
  id SERIAL PRIMARY KEY,
  scenario TEXT NOT NULL,
  language TEXT NOT NULL CHECK (language IN ('en','ar','he')),
  name TEXT NOT NULL,
  difficulty TEXT NOT NULL DEFAULT 'medium' CHECK (difficulty IN ('easy','medium','hard')),
  subject TEXT NOT NULL,
  sender_name TEXT NOT NULL,
  sender_email TEXT NOT NULL,
  body_html TEXT NOT NULL,
  sms_text TEXT,
  landing_title TEXT NOT NULL,
  landing_fields JSONB NOT NULL DEFAULT '[]',
  red_flags JSONB NOT NULL DEFAULT '[]',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (scenario, language)
);

CREATE TABLE IF NOT EXISTS ai_activity (
  id SERIAL PRIMARY KEY,
  user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  task TEXT NOT NULL,
  model TEXT NOT NULL,
  outcome TEXT NOT NULL,
  duration_ms INTEGER NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS campaigns (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  template_id INTEGER NOT NULL REFERENCES templates(id),
  delivery TEXT NOT NULL DEFAULT 'inbox' CHECK (delivery IN ('inbox','email','sms')),
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','scheduled','running','completed')),
  scheduled_at TIMESTAMPTZ,
  launched_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS recipients (
  id SERIAL PRIMARY KEY,
  campaign_id INTEGER NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
  employee_id INTEGER NOT NULL REFERENCES employees(id) ON DELETE RESTRICT,
  template_id INTEGER NOT NULL REFERENCES templates(id),
  token TEXT NOT NULL UNIQUE,
  error TEXT,
  sent_at TIMESTAMPTZ,
  opened_at TIMESTAMPTZ,
  clicked_at TIMESTAMPTZ,
  submitted_at TIMESTAMPTZ,
  educated_at TIMESTAMPTZ,
  reported_at TIMESTAMPTZ,
  UNIQUE (campaign_id, employee_id)
);
CREATE INDEX IF NOT EXISTS recipients_employee_idx ON recipients (employee_id);

-- Idempotent upgrades for a database created before the SMS channel existed.
ALTER TABLE employees ADD COLUMN IF NOT EXISTS phone TEXT;
ALTER TABLE employees ADD COLUMN IF NOT EXISTS sms_consent BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE templates ADD COLUMN IF NOT EXISTS sms_text TEXT;
ALTER TABLE campaigns DROP CONSTRAINT IF EXISTS campaigns_delivery_check;
ALTER TABLE campaigns ADD CONSTRAINT campaigns_delivery_check CHECK (delivery IN ('inbox','email','sms'));

-- Idempotent upgrade for the automatic awareness reminder (sent once to anyone who did not click).
ALTER TABLE recipients ADD COLUMN IF NOT EXISTS reminder_sent_at TIMESTAMPTZ;

-- Existing accounts start at version zero; a password change revokes their issued tokens.
ALTER TABLE users ADD COLUMN IF NOT EXISTS auth_version INTEGER NOT NULL DEFAULT 0;

-- Keep historical recipient evidence when an employee is still referenced by a campaign.
ALTER TABLE recipients DROP CONSTRAINT IF EXISTS recipients_employee_id_fkey;
ALTER TABLE recipients ADD CONSTRAINT recipients_employee_id_fkey
  FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE RESTRICT;

-- Immutable shared content avoids copying large logos once per employee.
CREATE TABLE IF NOT EXISTS mail_content (
  id SERIAL PRIMARY KEY,
  campaign_id INTEGER NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
  template_id INTEGER NOT NULL REFERENCES templates(id),
  kind TEXT NOT NULL CHECK (kind IN ('campaign','reminder')),
  provider TEXT NOT NULL,
  from_address TEXT NOT NULL,
  app_url TEXT NOT NULL,
  api_url TEXT NOT NULL,
  subject TEXT NOT NULL,
  from_name TEXT NOT NULL,
  html TEXT NOT NULL,
  language TEXT NOT NULL,
  UNIQUE (campaign_id, template_id, kind)
);
CREATE TABLE IF NOT EXISTS mail_jobs (
  id SERIAL PRIMARY KEY,
  recipient_id INTEGER NOT NULL REFERENCES recipients(id) ON DELETE CASCADE,
  content_id INTEGER NOT NULL REFERENCES mail_content(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('campaign','reminder')),
  context JSONB NOT NULL,
  idempotency_key TEXT NOT NULL UNIQUE,
  state TEXT NOT NULL DEFAULT 'pending' CHECK (state IN ('pending','sending','retry','accepted','review','failed','cancelled')),
  attempts INTEGER NOT NULL DEFAULT 0,
  first_attempt_at TIMESTAMPTZ,
  next_attempt_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  lease_until TIMESTAMPTZ,
  lease_token TEXT,
  provider_message_id TEXT,
  provider_status TEXT,
  provider_event_at TIMESTAMPTZ,
  last_error TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (recipient_id, kind)
);
CREATE INDEX IF NOT EXISTS mail_jobs_due_idx ON mail_jobs (next_attempt_at, id) WHERE state IN ('pending','retry');
CREATE INDEX IF NOT EXISTS mail_jobs_provider_idx ON mail_jobs (provider_message_id);
CREATE TABLE IF NOT EXISTS mail_events (
  event_id TEXT PRIMARY KEY,
  provider_message_id TEXT NOT NULL,
  event_type TEXT NOT NULL,
  occurred_at TIMESTAMPTZ NOT NULL,
  received_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS mail_events_message_idx ON mail_events (provider_message_id, occurred_at DESC);
CREATE INDEX IF NOT EXISTS recipients_sent_at_idx ON recipients (sent_at);
CREATE INDEX IF NOT EXISTS recipients_campaign_id_idx ON recipients (campaign_id, id);
