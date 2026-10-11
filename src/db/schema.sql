-- ============================================================
-- Laura's Waakye — Database Schema
-- ============================================================
-- This file creates every table the bot and dashboard need.
-- Run this once, straight after creating your database, using:
--   psql "your-connection-string" -f src/db/schema.sql
-- ============================================================

-- Custom types (these act like a fixed dropdown list for a column,
-- so the database itself rejects invalid values like "statuss")
CREATE TYPE order_status AS ENUM ('received', 'preparing', 'ready', 'completed', 'cancelled');
CREATE TYPE fulfillment_type AS ENUM ('pickup', 'delivery');
CREATE TYPE payment_status AS ENUM ('pending', 'paid', 'cash');
CREATE TYPE conversation_step AS ENUM (
  'branch_selection', 'browsing', 'item_quantity', 'item_extras',
  'item_drink', 'item_drink_qty', 'item_notes', 'cart_review', 'checkout',
  'fulfillment', 'delivery_address', 'payment', 'with_staff'
);
CREATE TYPE staff_role AS ENUM ('owner', 'staff');
CREATE TYPE menu_category AS ENUM ('food', 'extra', 'drink');

-- ============================================================
-- branches — the two shop locations
-- ============================================================
CREATE TABLE branches (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ============================================================
-- menu_items — every dish, extra, and drink, tagged by branch
-- ============================================================
CREATE TABLE menu_items (
  id SERIAL PRIMARY KEY,
  branch_id INTEGER NOT NULL REFERENCES branches(id),
  name TEXT NOT NULL,
  description TEXT,
  price NUMERIC(10, 2) NOT NULL,
  category menu_category NOT NULL,
  is_available BOOLEAN NOT NULL DEFAULT true,
  image_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_menu_items_branch_category ON menu_items(branch_id, category);

-- ============================================================
-- customers — one row per WhatsApp number that has messaged
-- ============================================================
CREATE TABLE customers (
  id SERIAL PRIMARY KEY,
  whatsapp_number TEXT NOT NULL UNIQUE,
  name TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_order_at TIMESTAMPTZ
);

-- ============================================================
-- daily_order_counters — powers the "Order #4" numbering,
-- reset per branch, per day, safely even with many orders at once
-- ============================================================
CREATE TABLE daily_order_counters (
  branch_id INTEGER NOT NULL REFERENCES branches(id),
  order_date DATE NOT NULL,
  last_number INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (branch_id, order_date)
);

-- ============================================================
-- orders — one row per confirmed order
-- ============================================================
CREATE TABLE orders (
  id SERIAL PRIMARY KEY,
  daily_sequence INTEGER NOT NULL,
  order_date DATE NOT NULL DEFAULT CURRENT_DATE,
  branch_id INTEGER NOT NULL REFERENCES branches(id),
  customer_id INTEGER NOT NULL REFERENCES customers(id),
  status order_status NOT NULL DEFAULT 'received',
  fulfillment_type fulfillment_type NOT NULL,
  delivery_address TEXT,
  total_amount NUMERIC(10, 2) NOT NULL,
  payment_status payment_status NOT NULL DEFAULT 'pending',
  momo_reference_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (branch_id, order_date, daily_sequence)
);

CREATE INDEX idx_orders_status ON orders(status);
CREATE INDEX idx_orders_created_at ON orders(created_at DESC);

-- ============================================================
-- order_items — what's actually inside each order
-- ============================================================
CREATE TABLE order_items (
  id SERIAL PRIMARY KEY,
  order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  menu_item_id INTEGER NOT NULL REFERENCES menu_items(id),
  quantity INTEGER NOT NULL DEFAULT 1,
  notes TEXT,
  unit_price NUMERIC(10, 2) NOT NULL,
  subtotal NUMERIC(10, 2) NOT NULL
);

-- ============================================================
-- conversation_state — where each customer currently is
-- mid-order (cleared out after 2 hours of inactivity)
-- ============================================================
CREATE TABLE conversation_state (
  id SERIAL PRIMARY KEY,
  customer_id INTEGER NOT NULL UNIQUE REFERENCES customers(id),
  current_step conversation_step NOT NULL DEFAULT 'branch_selection',
  selected_branch_id INTEGER REFERENCES branches(id),
  cart_data JSONB NOT NULL DEFAULT '[]',
  pending_item JSONB,
  miss_count INTEGER NOT NULL DEFAULT 0,
  last_interaction_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_conversation_last_interaction ON conversation_state(last_interaction_at);

-- ============================================================
-- staff_users — dashboard logins
-- ============================================================
CREATE TABLE staff_users (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  phone_or_email TEXT NOT NULL UNIQUE,
  role staff_role NOT NULL DEFAULT 'staff',
  password_hash TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ============================================================
-- raw_messages — the safety net. Every inbound WhatsApp message
-- gets saved here, untouched, before the bot tries to do anything
-- with it. Nothing is ever lost, even if parsing fails.
-- ============================================================
CREATE TABLE raw_messages (
  id SERIAL PRIMARY KEY,
  whatsapp_message_id TEXT UNIQUE,
  customer_id INTEGER REFERENCES customers(id),
  raw_payload JSONB NOT NULL,
  processed BOOLEAN NOT NULL DEFAULT false,
  received_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ============================================================
-- staff_alerts — things that need a human (bot confused, order
-- change requests, errors, customer sent a voice note, etc.)
-- ============================================================
CREATE TABLE staff_alerts (
  id SERIAL PRIMARY KEY,
  customer_id INTEGER REFERENCES customers(id),
  whatsapp_number TEXT NOT NULL,
  reason TEXT NOT NULL,
  detail TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  resolved_at TIMESTAMPTZ
);

CREATE INDEX idx_staff_alerts_open ON staff_alerts(updated_at) WHERE resolved_at IS NULL;

-- ============================================================
-- Seed the two branches so the app has something to reference
-- immediately. Menu items get added via the dashboard later (B3),
-- but you can also insert them here for initial testing.
-- ============================================================
INSERT INTO branches (name) VALUES ('Adenta'), ('East Legon');
