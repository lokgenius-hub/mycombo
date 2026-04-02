-- ============================================================
--  NEW TENANT SEED — Ready-made SQL for any new customer
--
--  HOW TO USE:
--  1. Find & Replace 'raj-darbar' → your new tenant_id
--  2. Find & Replace 'Raj Darbar Restaurant' → actual name
--  3. Update phone, email, address, etc to real values
--  4. Run in: Supabase Dashboard → SQL Editor → New Query
-- ============================================================

-- ─── 1. Site Config (all display text, contact info) ────────
-- This is the data the customer will edit via Admin → Site Config
-- Insert defaults here — customer customizes from admin panel later.
--
-- NOTE: config_value uses COALESCE('') to handle both nullable and NOT NULL schemas

INSERT INTO site_config (tenant_id, config_key, config_value, label, category) VALUES

  -- Contact
  ('raj-darbar', 'hotel_name',        'Raj Darbar Restaurant',          'Property Name',        'contact'),
  ('raj-darbar', 'tagline',           'Flavours Fit for Royalty',        'Tagline',              'contact'),
  ('raj-darbar', 'description',       'Authentic North Indian restaurant serving traditional recipes with a royal touch.', 'Meta Description', 'contact'),
  ('raj-darbar', 'phone',             '+91 98765 43210',                 'Phone',                'contact'),
  ('raj-darbar', 'phone_2',           '',                                'Phone 2 (optional)',   'contact'),
  ('raj-darbar', 'email',             'info@rajdarbar.com',              'Email',                'contact'),
  ('raj-darbar', 'whatsapp',          '919876543210',                    'WhatsApp (with code)', 'contact'),
  ('raj-darbar', 'address',           'Main Road, Near Bus Stand, Your City, State 000000', 'Address', 'contact'),
  ('raj-darbar', 'gst_number',        '09XXXXXXXXXXXXX',                 'GST Number',           'contact'),
  ('raj-darbar', 'restaurant_hours',  '10:00 AM – 11:00 PM',            'Restaurant Hours',     'contact'),
  ('raj-darbar', 'reception_hours',   'Mon–Sun, 10 AM – 11 PM',         'Reception Hours',      'contact'),

  -- Social
  ('raj-darbar', 'facebook_url',      'https://facebook.com',            'Facebook URL',         'social'),
  ('raj-darbar', 'instagram_url',     'https://instagram.com',           'Instagram URL',        'social'),
  ('raj-darbar', 'youtube_url',       'https://youtube.com',             'YouTube URL',          'social'),

  -- Maps
  ('raj-darbar', 'google_maps_embed', 'https://maps.google.com/maps?q=Your+City+India&t=&z=14&ie=UTF8&iwloc=&output=embed', 'Google Maps Embed URL', 'maps'),
  ('raj-darbar', 'google_maps_link',  'https://maps.google.com/?q=Your+City+India',                                         'Google Maps Link',      'maps'),

  -- Homepage
  ('raj-darbar', 'about_heading',     'A Legacy of Authentic Flavours',  'About Heading',        'homepage'),
  ('raj-darbar', 'about_text_1',      'Welcome to Raj Darbar, where every dish is prepared with handpicked spices and time-honoured recipes passed down through generations.', 'About Text 1', 'homepage'),
  ('raj-darbar', 'about_text_2',      'Whether it''s a family dinner, a celebration, or just craving the best dal makhani in town — we promise an experience worth remembering.', 'About Text 2', 'homepage'),
  ('raj-darbar', 'location_text',     'Conveniently located near the main bus stand. Ample parking available. We welcome walk-ins and reservations.', 'Location Text', 'homepage'),

  -- Restaurant page
  ('raj-darbar', 'restaurant_tagline', 'Authentic North Indian flavours, crafted fresh every day', 'Restaurant Tagline', 'restaurant'),
  ('raj-darbar', 'restaurant_about',   'Our kitchen uses locally sourced, seasonal ingredients. From tandoor-fired breads to slow-cooked gravies — every dish tells a story.', 'Restaurant About', 'restaurant'),

  -- Notifications (email alerts when enquiry is submitted)
  -- Update these after delivery with the customer's email addresses:
  ('raj-darbar', 'notify_email',            'info@rajdarbar.com',  'Alert Email (main/fallback)',  'notifications'),
  ('raj-darbar', 'notify_email_hotel',       '',                    'Hotel Dept Email',             'notifications'),
  ('raj-darbar', 'notify_email_restaurant',  '',                    'Restaurant Dept Email',        'notifications'),
  ('raj-darbar', 'notify_email_events',      '',                    'Events Dept Email',            'notifications'),
  ('raj-darbar', 'notify_email_travel',      '',                    'Travel Dept Email',            'notifications')
  -- SMTP sender credentials → set in Supabase Dashboard → Edge Functions → Secrets:
  --   SMTP_USER_RAJ-DARBAR = noreply@rajdarbar.com
  --   SMTP_PASS_RAJ-DARBAR = xxxx-xxxx-xxxx-xxxx  (Gmail App Password)

ON CONFLICT (tenant_id, config_key) DO NOTHING;

-- ─── 2. Loyalty Coin Config ──────────────────────────────────
INSERT INTO coin_config (tenant_id, spend_per_coin, coin_value, min_redeem)
VALUES ('raj-darbar', 100, 1, 10)
ON CONFLICT (tenant_id) DO NOTHING;

-- ─── 3. Restaurant Tables ────────────────────────────────────
-- Adjust table names and capacity to match the actual layout
INSERT INTO restaurant_tables (tenant_id, name, capacity) VALUES
  ('raj-darbar', 'T-1',  2),
  ('raj-darbar', 'T-2',  2),
  ('raj-darbar', 'T-3',  4),
  ('raj-darbar', 'T-4',  4),
  ('raj-darbar', 'T-5',  6),
  ('raj-darbar', 'T-6',  6),
  ('raj-darbar', 'VIP-1', 4),
  ('raj-darbar', 'VIP-2', 8)
ON CONFLICT DO NOTHING;

-- ─── 4. Sample Menu Items ────────────────────────────────────
-- Customer adds real menu via Admin → Menu later.
-- This gives starter content so the menu page isn't empty on launch.
INSERT INTO menu_items (tenant_id, name, category, price, is_veg, tax_rate, sort_order) VALUES
  ('raj-darbar', 'Paneer Tikka',         'Starters',       280, TRUE,  5,  1),
  ('raj-darbar', 'Chicken Tikka',        'Starters',       320, FALSE, 5,  2),
  ('raj-darbar', 'Veg Spring Rolls',     'Starters',       200, TRUE,  5,  3),
  ('raj-darbar', 'Dal Makhani',          'Main Course',    240, TRUE,  5,  4),
  ('raj-darbar', 'Butter Chicken',       'Main Course',    340, FALSE, 5,  5),
  ('raj-darbar', 'Paneer Butter Masala', 'Main Course',    280, TRUE,  5,  6),
  ('raj-darbar', 'Chicken Biryani',      'Rice & Biryani', 320, FALSE, 5,  7),
  ('raj-darbar', 'Veg Biryani',          'Rice & Biryani', 260, TRUE,  5,  8),
  ('raj-darbar', 'Garlic Naan',          'Breads',          60, TRUE,  5,  9),
  ('raj-darbar', 'Butter Roti',          'Breads',          30, TRUE,  5, 10),
  ('raj-darbar', 'Gulab Jamun',          'Desserts',        80, TRUE,  5, 11),
  ('raj-darbar', 'Lassi',                'Beverages',       80, TRUE,  0, 12),
  ('raj-darbar', 'Masala Chai',          'Beverages',       40, TRUE,  0, 13)
ON CONFLICT DO NOTHING;

-- ─── 5. Admin User for this tenant ──────────────────────────
-- Step 1: Run this node command in your Mac terminal to generate hash:
--
--   node -e "
--   const {createHash,randomBytes}=require('crypto');
--   const password='YOUR_PASSWORD';
--   const salt=randomBytes(16).toString('hex');
--   const hash=createHash('sha256').update(salt+password).digest('hex');
--   console.log(salt+':'+hash);"
--
-- Step 2: Paste the output below in place of PASTE_HASH_HERE
--
INSERT INTO admin_users (username, display_name, password_hash, role, is_active, tenant_id)
VALUES (
  'rajdarbar_admin',
  'Raj Darbar Manager',
  'PASTE_HASH_HERE',
  'admin',
  true,
  'raj-darbar'
)
ON CONFLICT (username) DO NOTHING;

-- ─── Done! ───────────────────────────────────────────────────
-- After running this SQL:
-- 1. Go to http://localhost:3002/admin/login
-- 2. Log in with username: rajdarbar_admin + your password
-- 3. Go to Admin → Site Config to update phone, address, maps link
-- 4. Go to Admin → Images to upload logo + hero photos
-- 5. Go to Admin → Menu to edit/delete sample items, add real ones
