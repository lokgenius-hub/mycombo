-- ─────────────────────────────────────────────────────────────────────────────
-- Migration: Notifications, API keys, and tenant_id foundation
-- Run this ONCE in Supabase SQL Editor (Dashboard → SQL Editor → Run)
-- ─────────────────────────────────────────────────────────────────────────────

-- 1. Add per-tenant notification & API key config entries
--    Each hotel fills these in via Admin → Site Configuration → Notifications
INSERT INTO site_config (config_key, config_value, label, category) VALUES
  ('notify_email',  '', 'Admin Notification Email (where alerts go)',   'notifications'),
  ('smtp_user',     '', 'Gmail Address (sends the email)',              'notifications'),
  ('smtp_pass',     '', 'Gmail App Password (16-char, not real Gmail password)', 'notifications'),
  ('groq_api_key',  '', 'Groq API Key (AI Chatbot, leave blank to use shared)', 'notifications')
ON CONFLICT (config_key) DO NOTHING;

-- 2. Add tenant_id column to all shared tables (for future multi-tenant support).
--    All existing rows default to 'sharda' — nothing breaks.
DO $$ BEGIN
  ALTER TABLE site_config ADD COLUMN tenant_id TEXT NOT NULL DEFAULT 'sharda';
EXCEPTION WHEN duplicate_column THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE enquiries ADD COLUMN tenant_id TEXT NOT NULL DEFAULT 'sharda';
EXCEPTION WHEN duplicate_column THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE site_images ADD COLUMN tenant_id TEXT NOT NULL DEFAULT 'sharda';
EXCEPTION WHEN duplicate_column THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE rooms ADD COLUMN tenant_id TEXT NOT NULL DEFAULT 'sharda';
EXCEPTION WHEN duplicate_column THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE menu_items ADD COLUMN tenant_id TEXT NOT NULL DEFAULT 'sharda';
EXCEPTION WHEN duplicate_column THEN NULL;
END $$;

-- 3. Performance indexes for tenant lookups
CREATE INDEX IF NOT EXISTS idx_site_config_tenant ON site_config(tenant_id);
CREATE INDEX IF NOT EXISTS idx_enquiries_tenant    ON enquiries(tenant_id);
CREATE INDEX IF NOT EXISTS idx_site_images_tenant  ON site_images(tenant_id);
CREATE INDEX IF NOT EXISTS idx_rooms_tenant        ON rooms(tenant_id);
CREATE INDEX IF NOT EXISTS idx_menu_tenant         ON menu_items(tenant_id);

-- ─────────────────────────────────────────────────────────────────────────────
-- AFTER RUNNING THIS:
-- 1. Go to Admin → Site Configuration → Notifications
-- 2. Fill in:
--    • notify_email  = youremail@gmail.com   (where enquiry alerts are sent)
--    • smtp_user     = sender@gmail.com       (Gmail account for sending)
--    • smtp_pass     = xxxx xxxx xxxx xxxx    (Gmail App Password, 16 chars)
--    • groq_api_key  = gsk_...                (leave blank to use shared key)
-- 3. Deploy edge functions:
--    supabase functions deploy chat-ai
--    supabase functions deploy notify-enquiry
-- ─────────────────────────────────────────────────────────────────────────────
