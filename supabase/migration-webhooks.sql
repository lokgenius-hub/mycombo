-- ══════════════════════════════════════════════════════════
-- WEBHOOK CONFIGS — Outbound order forwarding
-- Run this in Supabase SQL Editor
-- ══════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS webhook_configs (
  id           UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id    TEXT NOT NULL DEFAULT 'sharda',
  name         TEXT NOT NULL,           -- human label: "PetPooja", "My App", "WhatsApp"
  platform     TEXT NOT NULL DEFAULT 'custom'
               CHECK (platform IN ('petpuja','posist','rista','eazydiner','custom')),
  url          TEXT NOT NULL,           -- the POST endpoint to call
  secret       TEXT,                    -- optional Bearer token / HMAC key
  trigger_on   TEXT[] NOT NULL DEFAULT ARRAY['new_order'],
               -- 'new_order', 'order_updated', 'new_third_party_order'
  is_active    BOOLEAN NOT NULL DEFAULT TRUE,
  last_called  TIMESTAMPTZ,
  last_status  INTEGER,                 -- HTTP status code of last delivery
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_webhooks_tenant ON webhook_configs(tenant_id, is_active);

ALTER TABLE webhook_configs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "auth_all_webhooks" ON webhook_configs FOR ALL TO authenticated USING (TRUE) WITH CHECK (TRUE);
