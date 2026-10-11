-- Run this once against your EXISTING database to add two conversation
-- steps that B2's logic needs, which weren't in the original B1 schema.
-- Safe to run even if you somehow already have them (IF NOT EXISTS).
--
--   psql postgres://localhost/user -f src/db/migrations/001_add_steps.sql

ALTER TYPE conversation_step ADD VALUE IF NOT EXISTS 'item_drink_qty';
ALTER TYPE conversation_step ADD VALUE IF NOT EXISTS 'checkout';
