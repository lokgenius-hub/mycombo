-- ══════════════════════════════════════════════════════════
-- OTA BOOKINGS SUPPORT
-- Adds `source` column to track where each enquiry came from:
--   'website'     → guest booked directly on your website (default)
--   'oyo'         → OYO Rooms booking notification
--   'makemytrip'  → MakeMyTrip booking notification
--   'goibibo'     → Goibibo booking notification
--   'booking_com' → Booking.com reservation notification
--   'cleartrip'   → Cleartrip travel booking
--   'yatra'       → Yatra holiday booking
--   'manual'      → added manually by admin
--
-- Run this ONCE in Supabase → SQL Editor.
-- ══════════════════════════════════════════════════════════

-- 1. Add source column
ALTER TABLE enquiries
  ADD COLUMN IF NOT EXISTS source TEXT NOT NULL DEFAULT 'website';

-- 2. Index for filtering by source in admin
CREATE INDEX IF NOT EXISTS idx_enquiries_source ON enquiries(tenant_id, source);

-- ══════════════════════════════════════════════════════════
-- After running this, deploy the webhook-bookings edge function:
--
--   supabase functions deploy webhook-bookings --no-verify-jwt
--
-- Your booking notification URL for OYO/MakeMyTrip/Goibibo etc.:
--   https://YOUR_PROJECT_REF.supabase.co/functions/v1/webhook-bookings?tenant=sharda&platform=oyo
--   https://YOUR_PROJECT_REF.supabase.co/functions/v1/webhook-bookings?tenant=sharda&platform=makemytrip
--   https://YOUR_PROJECT_REF.supabase.co/functions/v1/webhook-bookings?tenant=sharda&platform=booking_com
--   https://YOUR_PROJECT_REF.supabase.co/functions/v1/webhook-bookings?tenant=sharda&platform=cleartrip
--
-- Bookings appear in Admin → Enquiries with an OYO / MMT / Goibibo badge.
-- The notify-enquiry webhook also fires → admin gets email alert for each OTA booking.
-- ══════════════════════════════════════════════════════════
