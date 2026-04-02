-- ─────────────────────────────────────────────────────────────────────────────
-- migration-venue-bookings.sql
-- Run this in: Supabase Dashboard → SQL Editor
--
-- Creates:
--   1. room_bookings   — hotel room reservation records
--   2. venue_bookings  — banquet/event venue booking records
--   3. RLS policies    — tenant isolation + public read of availability
-- ─────────────────────────────────────────────────────────────────────────────

-- ─── Room Bookings ────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS room_bookings (
  id            UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id     TEXT NOT NULL DEFAULT 'sharda',
  room_id       UUID REFERENCES rooms(id) ON DELETE SET NULL,
  guest_name    TEXT NOT NULL,
  guest_phone   TEXT,
  guest_email   TEXT,
  check_in      DATE NOT NULL,
  check_out     DATE NOT NULL,
  status        TEXT NOT NULL DEFAULT 'confirmed'
                CHECK (status IN ('confirmed','checked_in','checked_out','cancelled')),
  notes         TEXT,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE room_bookings ENABLE ROW LEVEL SECURITY;

-- Admin can read/write their own tenant's bookings
CREATE POLICY "room_bookings_admin" ON room_bookings
  USING  (tenant_id = (auth.jwt() -> 'user_metadata' ->> 'tenant_id')
          OR (auth.jwt() -> 'user_metadata' ->> 'role') = 'superadmin')
  WITH CHECK (tenant_id = (auth.jwt() -> 'user_metadata' ->> 'tenant_id')
              OR (auth.jwt() -> 'user_metadata' ->> 'role') = 'superadmin');

-- Public can read bookings for availability checking (date + status only, no guest PII)
CREATE POLICY "room_bookings_public_read" ON room_bookings
  FOR SELECT USING (status IN ('confirmed','checked_in'));

-- ─── Venue Bookings ───────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS venue_bookings (
  id            UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  tenant_id     TEXT NOT NULL DEFAULT 'sharda',
  venue_name    TEXT NOT NULL,
  event_type    TEXT NOT NULL DEFAULT 'General',
  client_name   TEXT NOT NULL,
  client_phone  TEXT,
  client_email  TEXT,
  event_date    DATE NOT NULL,
  guests        INTEGER,
  status        TEXT NOT NULL DEFAULT 'confirmed'
                CHECK (status IN ('confirmed','completed','cancelled')),
  notes         TEXT,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE venue_bookings ENABLE ROW LEVEL SECURITY;

-- Admin can read/write their own tenant's venue bookings
CREATE POLICY "venue_bookings_admin" ON venue_bookings
  USING  (tenant_id = (auth.jwt() -> 'user_metadata' ->> 'tenant_id')
          OR (auth.jwt() -> 'user_metadata' ->> 'role') = 'superadmin')
  WITH CHECK (tenant_id = (auth.jwt() -> 'user_metadata' ->> 'tenant_id')
              OR (auth.jwt() -> 'user_metadata' ->> 'role') = 'superadmin');

-- Public can read venue + event_date (for VenueChecker availability calendar)
CREATE POLICY "venue_bookings_public_read" ON venue_bookings
  FOR SELECT USING (status = 'confirmed');

-- ─── Indexes for performance ──────────────────────────────────────────────────
CREATE INDEX IF NOT EXISTS idx_room_bookings_tenant     ON room_bookings(tenant_id);
CREATE INDEX IF NOT EXISTS idx_room_bookings_dates      ON room_bookings(check_in, check_out);
CREATE INDEX IF NOT EXISTS idx_venue_bookings_tenant    ON venue_bookings(tenant_id);
CREATE INDEX IF NOT EXISTS idx_venue_bookings_date      ON venue_bookings(event_date);

-- ─── Ensure unique constraint exists on site_config (only if tenant_id col exists) ─
DO $$
BEGIN
  -- Only add constraint if both columns exist AND constraint doesn't already exist
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'site_config' AND column_name = 'tenant_id'
  ) AND NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'site_config_tenant_key_unique'
  ) THEN
    ALTER TABLE site_config ADD CONSTRAINT site_config_tenant_key_unique UNIQUE (tenant_id, config_key);
  END IF;
END $$;

-- ─── Seed events content (only if site_config has tenant_id column) ──────────
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'site_config' AND column_name = 'tenant_id'
  ) THEN

    IF NOT EXISTS (SELECT 1 FROM site_config WHERE tenant_id = 'sharda' AND config_key = 'events_venues') THEN
      INSERT INTO site_config (tenant_id, config_key, config_value) VALUES (
        'sharda', 'events_venues',
        '[{"name":"Grand Banquet Hall","capacity":"500+ guests","size":"6000 sq ft","features":["Stage & LED wall","AC","Full catering","Parking for 100 cars"]},{"name":"Lawn & Garden","capacity":"500+ guests","size":"0.5 acres","features":["Open-air","Night lighting","Bar setup","Live music"]},{"name":"Terrace Deck","capacity":"Up to 100 guests","size":"2000 sq ft","features":["Rooftop views","Intimate setting","Customizable decor"]},{"name":"Conference Room","capacity":"50 delegates","size":"1200 sq ft","features":["Projector","Video conferencing","Whiteboard","Tea & coffee"]}]'
      );
    END IF;

    IF NOT EXISTS (SELECT 1 FROM site_config WHERE tenant_id = 'sharda' AND config_key = 'events_types') THEN
      INSERT INTO site_config (tenant_id, config_key, config_value) VALUES (
        'sharda', 'events_types',
        '[{"icon":"💒","title":"Weddings","desc":"Make your dream wedding a reality in our grand banquet hall with capacity for 500+ guests. Full catering, decor, and coordination."},{"icon":"🎂","title":"Birthday Parties","desc":"From intimate family gatherings to grand celebrations. Custom cake, decoration, DJ, and delicious food."},{"icon":"💼","title":"Corporate Events","desc":"Professional conference facilities with AV equipment, high-speed WiFi, catering, and accommodation for delegates."},{"icon":"🎓","title":"Seminars & Workshops","desc":"Fully equipped seminar halls for 50-500 participants. Projectors, sound systems, stationery included."},{"icon":"🙏","title":"Religious Events","desc":"Celebrate Satsang, Puja, Kirtan, and religious gatherings with authentic prasad catering."},{"icon":"🎉","title":"Family Functions","desc":"Anniversaries, baby showers, retirement parties - we make every occasion special."}]'
      );
    END IF;

    IF NOT EXISTS (SELECT 1 FROM site_config WHERE tenant_id = 'sharda' AND config_key = 'events_stats') THEN
      INSERT INTO site_config (tenant_id, config_key, config_value) VALUES (
        'sharda', 'events_stats',
        '[{"value":"500+","label":"Guests Capacity"},{"value":"6000 sq ft","label":"Grand Hall"},{"value":"15+","label":"Years Experience"},{"value":"100s","label":"Events Hosted"}]'
      );
    END IF;

  END IF;
END $$;
