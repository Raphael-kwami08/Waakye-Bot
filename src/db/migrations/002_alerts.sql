-- Adds what the staff-alert feature needs. Run once on your EXISTING
-- database:
--   psql postgres://localhost/user -f src/db/migrations/002_alerts.sql

-- A new conversation step: the customer is now talking to a human
ALTER TYPE conversation_step ADD VALUE IF NOT EXISTS 'with_staff';

-- Counts how many times in a row the bot failed to understand someone
ALTER TABLE conversation_state ADD COLUMN IF NOT EXISTS miss_count INTEGER NOT NULL DEFAULT 0;

-- The list of things that need a human's attention
CREATE TABLE IF NOT EXISTS staff_alerts (
  id SERIAL PRIMARY KEY,
  customer_id INTEGER REFERENCES customers(id),
  whatsapp_number TEXT NOT NULL,
  reason TEXT NOT NULL,
  detail TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  resolved_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_staff_alerts_open ON staff_alerts(updated_at) WHERE resolved_at IS NULL;
