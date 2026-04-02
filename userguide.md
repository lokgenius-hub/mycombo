# Complete Fresh-Start Guide
## Sharda Palace / Multi-tenant Hospitality Platform

> **Last updated:** June 2025

---

## IMPORTANT: The 500 MB Limit Explained

Your concern about 'only 2 customers per Supabase account' is a misunderstanding.

**Supabase Free tier gives you:**

| Resource | Limit | What it means for restaurants |
|---|---|---|
| PostgreSQL database | 500 MB | All table rows: orders, menus, config, staff logs |
| File storage | 1 GB | Images you upload via the admin panel |
| Edge Functions | 500K calls/month | Order forwarding, Zomato/Swiggy webhooks |
| Realtime connections | 200 simultaneous | Admin order notifications |

**500 MB of database rows = tens of millions of records.**
A typical restaurant generates about **50 KB of database data per month** (orders, menu changes, staff logs).
That means one Supabase project can run **20-40 restaurant tenants for many years** before approaching 500 MB.

**You do NOT need a new Supabase account per client.** The `tenant_id` column in every table
was built so Sharda Palace, Raj Darbar, and any future clients share one project safely.
Their data is completely isolated from each other.

The only real reason to create a second project:
- You upload many images and approach the **1 GB file storage** limit
- You somehow reach **500 MB of DB rows** (years of heavy use, dozens of restaurants)

**One Supabase project handles all your clients indefinitely.**

---

## Part 1 - Create a Fresh Supabase Project

### Step 1 - Create the project

1. Go to https://supabase.com -> Sign in -> **New Project**
2. Fill in:
   - **Name:** `sharda-main` (or any name)
   - **Database Password:** save this somewhere safe
   - **Region:** South Asia (Mumbai) - best latency for India
3. Wait ~2 minutes (green status = ready)

### Step 2 - Run the complete schema SQL

1. In your project -> **SQL Editor** in the left sidebar
2. Click **+ New query**
3. Open `supabase/SETUP-COMPLETE-FRESH.sql` from this project
4. Copy **all** its contents -> paste into SQL Editor -> click **Run**
5. You should see: *'Success. No rows returned'*

This creates all 25 tables, indexes, RLS policies, image storage bucket, and seed data in one shot.

### Step 3 - Enable Realtime for order tables

Supabase has moved this setting. Use **either** method below:

**Method A - SQL Editor (recommended, always works):**

1. Go to **SQL Editor** in the left sidebar
2. Run this query:

```sql
ALTER PUBLICATION supabase_realtime
  ADD TABLE online_orders, third_party_orders, kot_tickets, enquiries;
```

**Method B - Dashboard UI (newer Supabase versions):**

1. Go to **Database -> Publications** in the left sidebar
2. Click on **`supabase_realtime`**
3. Under **Tables**, enable:
   - `online_orders`
   - `third_party_orders`
   - `kot_tickets`
   - `enquiries`
4. Save

> Without this, the live order alarm in the admin panel will not work.

### Step 4 - Get your project credentials

1. Go to **Project Settings -> API** (gear icon at bottom of sidebar)
2. Copy and save:
   - **Project URL** - e.g. `https://abcdefghijkl.supabase.co`
   - **anon public key** - long string starting with `eyJhb...`

> Never use the `service_role` key in your frontend - it bypasses all security.

---

## Part 2 - Configure the Web App

### Step 5 - Update .env.local

Open (or create) `mysharda/.env.local`:

```
NEXT_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
NEXT_PUBLIC_TENANT_ID=sharda
NEXT_PUBLIC_HOTEL_NAME=Sharda Palace
NEXT_PUBLIC_FEATURES=hotel,events,travel,restaurant,blog,pos,coins,staff,gallery
```

For the Raj Darbar deployment:

```
NEXT_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=(same anon key)
NEXT_PUBLIC_TENANT_ID=raj-darbar
NEXT_PUBLIC_HOTEL_NAME=Raj Darbar
NEXT_PUBLIC_FEATURES=restaurant,pos,coins
```

Both sites point to the **same Supabase project** - just different `NEXT_PUBLIC_TENANT_ID`.

### Step 6 - Create admin users (Dashboard UI, no CLI)

**In Supabase Dashboard -> Authentication -> Users:**
1. Click **Add user -> Create new user**
2. Enter email + password (e.g. `admin@shardapalace.in` / `Sharda@2024`)
3. Click **Create user**

**Then in SQL Editor, set their tenant and role:**

```sql
-- Sharda Palace admin
UPDATE auth.users
SET raw_user_meta_data = jsonb_build_object(
  'tenant_id',    'sharda',
  'role',         'admin',
  'display_name', 'Sharda Admin'
)
WHERE email = 'admin@shardapalace.in';
```

```sql
-- Raj Darbar admin (same project, different tenant_id)
UPDATE auth.users
SET raw_user_meta_data = jsonb_build_object(
  'tenant_id',    'raj-darbar',
  'role',         'admin',
  'display_name', 'Raj Darbar Admin'
)
WHERE email = 'rajdarbar@yourdomain.com';
```

```sql
-- Superadmin - can see ALL tenants
UPDATE auth.users
SET raw_user_meta_data = jsonb_build_object(
  'role', 'superadmin'
)
WHERE email = 'you@yourdomain.com';
```

### Step 7 - Add site config for Raj Darbar tenant

> **Why only Raj Darbar?**
> `SETUP-COMPLETE-FRESH.sql` already seeds all config for `sharda` (hotel name, phone, address, etc.)
> and also pre-seeds Raj Darbar's `coin_config`. The only thing missing for Raj Darbar is its
> `site_config` rows — run just this:

```sql
INSERT INTO site_config (tenant_id, config_key, config_value, label, category, sort_order) VALUES
  ('raj-darbar', 'hotel_name', 'Raj Darbar',              'Hotel Name', 'general', 1),
  ('raj-darbar', 'phone',      '+91 99999 11111',          'Phone',      'contact', 2),
  ('raj-darbar', 'address',    'Your City, Uttar Pradesh', 'Address',    'contact', 3)
ON CONFLICT (tenant_id, config_key) DO NOTHING;
```

> For any **new tenant beyond these two**, follow Part 6 which covers both `coin_config` and `site_config` together.

---

## Part 3 - Edge Functions (Supabase Dashboard - No CLI Needed)

There are **6 Edge Functions** in this project:

| Function | What it does | JWT Verify |
|---|---|---|
| `webhook-orders` | Receives inbound orders FROM Zomato/Swiggy | **OFF** |
| `forward-order` | Sends outbound orders TO PetPooja / your apps | **OFF** |
| `chat-ai` | AI chatbot — keeps API key secure on server side | **OFF** |
| `notify-enquiry` | Sends email alert to admin when a new enquiry arrives | **OFF** |
| `webhook-bookings` | Receives OTA bookings from OYO/MMT/Goibibo/Booking.com/etc. | **OFF** |
| `notify-booking-status` | Sends guest email when admin confirms or declines a booking | **OFF** |

> All functions need JWT verification turned **OFF**.

### Deploy via Dashboard UI

For each function:

1. Go to **Edge Functions** in the left sidebar
2. Click **Deploy a new function**
3. Set the function name (e.g. `notify-booking-status`)
4. Paste the full code from `supabase/functions/<name>/index.ts`
5. **Turn OFF 'Enforce JWT Verification'**
6. Click **Deploy**

### Database Webhooks needed

| Webhook name | Table | Event | → Function |
|---|---|---|---|
| `new-enquiry-email` | `enquiries` | INSERT | `notify-enquiry` |
| `booking-status-email` | `enquiries` | UPDATE | `notify-booking-status` |

Create both webhooks in **Supabase Dashboard → Database → Webhooks**. Set Method=POST, add header `Authorization: Bearer <service-role-key>`.

### How per-tenant email works

> **Each tenant uses their own Gmail account.** Sharda's enquiries are sent from Sharda's Gmail.
> Raj Darbar's enquiries are sent from Raj Darbar's Gmail. They are completely separate.
>
> The `notify-enquiry` function reads `notify_email` and dept-specific alert emails from the
> `site_config` table **filtered by `tenant_id`** — so the correct recipient is always used.
>
> **SMTP sender credentials** (`smtp_user` / `smtp_pass`) are **no longer stored in the database**.
> They live in Supabase Edge Function Secrets only — see the secrets section below.
>
> The global Supabase secrets are the fallback used when no tenant-specific secret is found.

| Config key in site_config | What it is |
|---|---|
| `notify_email` | Main/fallback email where alerts are delivered |
| `notify_email_hotel` | Hotel dept alert email |
| `notify_email_restaurant` | Restaurant dept alert email |
| `notify_email_events` | Events dept alert email |
| `notify_email_travel` | Travel dept alert email |

These are set by you (or the client) from **Admin panel → Site Configuration → Notifications**.

### Set Edge Function secrets

> **Security note:** These secrets are stored **only on Supabase's servers** — inside the Edge Function runtime.
> They are **never sent to the browser, the Electron app, or any frontend**.
> The Electron app and website only ever use the `anon` public key, which is safe to expose.
> The `SUPABASE_SERVICE_ROLE_KEY` stays locked inside Supabase and is only used server-side.

1. Go to **Project Settings → Edge Functions**
2. Under **Secrets**, add all of the following:

```
# Required for order forwarding webhook auth
WEBHOOK_SECRET = any_random_string_you_make_up

# Required for AI chatbot (get free key at console.groq.com)
GROQ_API_KEY = gsk_YOUR_GROQ_KEY

# Global fallback SMTP — used only if no tenant-specific secret is set
SMTP_USER   = yourfallback@gmail.com
SMTP_PASS   = xxxx-xxxx-xxxx-xxxx
ADMIN_EMAIL = fallback_alerts@gmail.com

# Per-tenant SMTP — one pair per tenant (replace SHARDA with tenant ID uppercased)
# These take priority over the global SMTP_USER / SMTP_PASS above
SMTP_USER_SHARDA     = noreply@shardapalace.in
SMTP_PASS_SHARDA     = xxxx-xxxx-xxxx-xxxx
SMTP_USER_RAJDARBAR  = noreply@rajdarbar.com
SMTP_PASS_RAJDARBAR  = xxxx-xxxx-xxxx-xxxx

# Used by chat-ai and notify-enquiry to read site_config from DB
# This stays on Supabase servers only — never in the app
SUPABASE_URL              = https://YOUR_PROJECT_REF.supabase.co
SUPABASE_SERVICE_ROLE_KEY = eyJ...  (from Project Settings -> API -> service_role)
```

> **How to get a Gmail App Password:**
> Google Account → Security → 2-Step Verification → ON → search "App passwords" → generate one for Mail.
> Copy the 16-character password. Each tenant should use a **dedicated Gmail account** for sending
> (e.g. `noreply@shardapalace.in`), not their personal Gmail.

> **GROQ is free** at https://console.groq.com — create account → API Keys → Create key.

> **Tenant ID → secret name:** The edge function auto-generates the key name.
> tenant_id `sharda` → looks for `SMTP_USER_SHARDA`.
> tenant_id `raj-darbar` → looks for `SMTP_USER_RAJ_DARBAR` (hyphens become underscores).

Use `WEBHOOK_SECRET` as the **Secret** field in Admin → Webhooks.

### Wire the Database Webhooks

> **What is automatic vs what needs manual setup — summary:**
>
> | Flow | Automatic after wiring? | What you must do manually |
> |---|---|---|
> | New enquiry → email to admin | ✅ Yes | Set `SMTP_USER_SHARDA` + `SMTP_PASS_SHARDA` in Supabase Secrets, and set `notify_email` in Admin → Config |
> | New order → forward to PetPooja/Posist/etc. | ✅ Yes, once configured | Add destination URL in **Admin → Webhooks** |
> | Zomato/Swiggy → your database | ✅ Yes, once registered | Register your webhook URL in **Zomato/Swiggy partner portal** |

---

**Webhook 1 — forward new orders to PetPooja / other apps:**

1. Go to **Database -> Webhooks** in the left sidebar
2. Click **Create a new hook**
3. Fill in:
   - Name: `forward-new-order`
   - Table: `online_orders`
   - Events: INSERT only
   - Type: **Supabase Edge Functions**
   - Function: `forward-order`
4. Click **Create webhook**
5. Repeat for table: `third_party_orders`

Then, to tell it **where** to forward orders (e.g. PetPooja):

1. Open your hotel admin panel in the browser (e.g. `https://yoursite.github.io/repo/admin`) or via the Electron desktop app
2. Log in and go to **Webhooks** in the left sidebar
3. Click **Add Webhook** and fill in:
   - **Name:** PetPooja (or any label)
   - **Platform:** select PetPooja from the dropdown
   - **URL:** your PetPooja API endpoint (from their partner portal)
   - **Secret:** your PetPooja Bearer token
4. Save — the `forward-order` function will now POST every new order to this URL automatically

> PetPooja integration: Register at https://www.petpooja.com/integration-partner to get your API endpoint + token.
> For Posist, Rista, EazyDiner, or your own server: same steps, just select the matching platform or "Custom URL".

---

**Webhook 2 — receive orders FROM Zomato / Swiggy:**

The `webhook-orders` function is your inbound URL. After deploying it, **register this URL in the Zomato/Swiggy partner portal**:

```
https://YOUR_PROJECT_REF.supabase.co/functions/v1/webhook-orders?tenant=sharda
```

For Raj Darbar:
```
https://YOUR_PROJECT_REF.supabase.co/functions/v1/webhook-orders?tenant=raj-darbar
```

Each tenant gets their own URL via the `?tenant=` parameter. The function auto-detects whether the payload is from Zomato or Swiggy based on the payload structure.

---

**Webhook 3 — email alert on new enquiry:**

1. Go to **Database -> Webhooks** in the left sidebar
2. Click **Create a new hook**
3. Fill in:
   - Name: `notify-new-enquiry`
   - Table: `enquiries`
   - Events: INSERT only
   - Type: **Supabase Edge Functions**
   - Function: `notify-enquiry`
4. Click **Create webhook**

This is **fully automatic** — once wired and SMTP Secrets configured in Supabase, every new enquiry triggers an email to the relevant department admin instantly. No other setup needed.

---

## Part 4 - Build and Deploy the Web App

### Build

```bash
cd mysharda
npm install
npm run build
```

Output in `mysharda/out/` - ready for GitHub Pages.

### GitHub repo secrets (for auto-deploy)

Set these in: repo -> Settings -> Secrets and variables -> Actions

```
NEXT_PUBLIC_SUPABASE_URL         https://xxx.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY    eyJhb...
NEXT_PUBLIC_TENANT_ID            sharda
NEXT_PUBLIC_HOTEL_NAME           Sharda Palace
NEXT_PUBLIC_FEATURES             hotel,events,travel,restaurant,blog,pos,coins,staff,gallery
```

---

## Part 6 - Feature Modules & What Each Customer Gets

The `NEXT_PUBLIC_FEATURES` variable controls exactly which modules are built. You set it per customer. Modules not listed simply do not exist in their build.

### Module List

| Module flag | What it includes | Auto-includes |
|---|---|---|
| `restaurant` | Public menu page, online ordering form | — |
| `pos` | POS terminal, sales reports | KOT kitchen, Tables, Menu management |
| `coins` | Loyalty coins/rewards system | — |
| `hotel` | Rooms page, room bookings, room service | — |
| `events` | Events/banquet page, venue bookings | — |
| `travel` | Travel packages page & admin | — |
| `staff` | Staff, attendance, expenses, inventory, users admin | — |
| `blog` | Blog page & admin | — |
| `gallery` | Public gallery page | — |

> **KOT, Tables, and Menu management** are never listed separately — they are automatically
> shown whenever `pos` or `restaurant` is active. You do not need to add them to the feature list.

### Bundle Examples

**Full hotel (Sharda Palace):**
```
NEXT_PUBLIC_FEATURES=hotel,events,travel,restaurant,blog,pos,coins,staff,gallery
```

**Restaurant + POS only (Raj Darbar):**
```
NEXT_PUBLIC_FEATURES=restaurant,pos,coins
```
Admin sees: Dashboard, POS, Sales, Menu, Online Orders, Tables, Enquiries, Calendar, KOT, Coins, Config

**POS + staff management, no public website:**
```
NEXT_PUBLIC_FEATURES=pos,staff
```
Admin sees: Dashboard, POS, Sales, Menu, KOT, Tables, Staff, Expenses, Inventory, Users, Config

**Hotel only, no restaurant/POS:**
```
NEXT_PUBLIC_FEATURES=hotel,events,staff,blog
```
Admin sees: Dashboard, Rooms, Enquiries, Events, Calendar, Blog, Staff, Expenses, Images, Config

### Updating features after delivery

1. Go to customer's GitHub repo → **Settings → Secrets and variables → Variables**
2. Edit `NEXT_PUBLIC_FEATURES`
3. Push any empty commit or trigger a re-deploy — GitHub Actions rebuilds in ~2 minutes
4. Feature appears/disappears on the live site automatically

You can also add or revoke features mid-contract this way. The customer never sees the env variable — only you control it.

---

## Part 7 - Troubleshooting SMTP Email

### Why email might not be received

In order of what to check:

**Step 1 — Check Supabase Edge Function logs**

Dashboard → Edge Functions → `notify-enquiry` → Logs

The function now prints detailed debug lines. Look for:
```
[notify-enquiry] tenant=sharda tenantKey=SHARDA
[notify-enquiry] enquiry_type="hotel" → adminEmail="hotel@sharda.com"
[notify-enquiry] smtpUser="noreply@sharda.com" smtpPass=✓ set
```

If you see `smtpPass=✗ MISSING` → the secret name is wrong. Check spelling.
If you see `adminEmail=""` → `notify_email` is blank in site_config.

**Step 2 — Verify the secret names**

The secret name is `SMTP_USER_` + tenant ID uppercased with hyphens replaced by underscores:
- tenant `sharda` → `SMTP_USER_SHARDA` / `SMTP_PASS_SHARDA`
- tenant `raj-darbar` → `SMTP_USER_RAJ_DARBAR` / `SMTP_PASS_RAJ_DARBAR`

Check: Dashboard → Edge Functions → Secrets — confirm the exact key names match.

**Step 3 — Redeploy the edge function after adding secrets**

After adding or changing secrets, redeploy:
```bash
supabase functions deploy notify-enquiry
```
Or via Dashboard → Edge Functions → `notify-enquiry` → Redeploy.

**Step 4 — Verify notify_email in site_config**

Run in SQL Editor:
```sql
SELECT config_key, config_value
FROM site_config
WHERE tenant_id = 'sharda'
  AND config_key LIKE 'notify_email%';
```
If `notify_email` is blank → set it in Admin → Site Config → Notifications.

**Step 5 — Check Gmail App Password**

- App Password is 16 chars (spaces don't matter — `abcd efgh ijkl mnop` and `abcdefghijklmnop` both work)
- 2-Step Verification must be ON on that Gmail account
- If App Password was revoked → generate a new one and update the secret

---

### Step A - Configure for this customer

Edit **`electron-admin/admin-config.json`** — only this file changes per customer:

```json
{
  "siteName":    "Sharda Palace",
  "downloadUrl": "https://shardapalace.github.io/sharda",
  "themeColor":  "#c9a84c"
}
```

`downloadUrl` is your GitHub Pages base URL — used for the background update check.

### Step B - Build the installer (on your Mac)

```bash
cd electron-admin
./build-installer.sh           # current platform
./build-installer.sh --win     # Windows .exe
./build-installer.sh --mac     # Mac .dmg
```

The script builds Next.js, copies files into the installer bundle, stamps `version.json`, then packages. Takes ~5 minutes.

Output in `electron-admin/dist/`:
- Windows: `Sharda-Admin-Setup-3.0.0.exe`
- Mac: `Sharda-Admin-3.0.0.dmg`

### Step C - Copy to the target laptop

Send via USB drive, Google Drive, or WhatsApp.

### Step D - Install on the target laptop

- **Windows:** Double-click the `.exe` → click Install → desktop shortcut is created
- **Mac:** Open the `.dmg` → drag app to Applications

> The target laptop does **NOT** need Node.js, npm, or any developer tools.

### Step E - First use

1. Open **Sharda Admin** from the desktop/dock
2. Log in with the credentials created in Step 6
3. **POS works immediately** — even if WiFi is down
4. When internet returns, any offline orders sync automatically

> **Updates:** When a new build is ready, run the build script and send the new installer.
> Staff install over the top — all their data is preserved.

### Keyboard shortcuts

| Shortcut | Page |
|---|---|
| Ctrl+1 | Dashboard |
| Ctrl+2 | POS Terminal |
| Ctrl+3 | KOT Kitchen |
| Ctrl+4 | Sales Report |
| Ctrl+5 | Online Orders |
| Ctrl+6 | Menu |
| Ctrl+7 | Bookings (Hotel / Event / Travel) |
| Ctrl+8 | Enquiries (Contact / General) |
| Ctrl+R | Reload page |
| Shift+Ctrl+R | Force refresh (bypass cache) |

All other pages are in the **Navigate** menu in the top menu bar:
Rooms, Events & Venues, Travel Packages, Calendar, Staff, Expenses, Inventory,
Blog, Gallery, Testimonials, Loyalty Coins, Site Config, Webhooks.

The **Help** menu provides:
- **About / Shortcuts** — version info and keyboard reference
- **Open in Browser** — opens the admin in your default browser
- **Check for Updates** — reloads to get the latest deployed version

---

## Part 6 - Adding a New Restaurant Client

No new Supabase project needed. Just add a new `tenant_id`.

### SQL Editor

```sql
-- Replace 'new-client' with actual slug (no spaces, use hyphens)
INSERT INTO coin_config (tenant_id)
VALUES ('new-client')
ON CONFLICT DO NOTHING;

INSERT INTO site_config (tenant_id, config_key, config_value, label, category, sort_order) VALUES
  ('new-client', 'hotel_name', 'New Restaurant Name', 'Hotel Name', 'general', 1),
  ('new-client', 'phone',      '+91 88888 00000',     'Phone',      'contact', 2)
ON CONFLICT DO NOTHING;
```

Create their admin user (Step 6) with `'tenant_id': 'new-client'`.

Build their website:

```bash
NEXT_PUBLIC_TENANT_ID=new-client NEXT_PUBLIC_HOTEL_NAME="New Restaurant" npm run build
```

Upload the `out/` folder to their hosting / GitHub Pages.

---

## Part 7 - When to Create a Second Supabase Project

Check current usage: **Supabase Dashboard -> Settings -> Usage**

Only create a new project if:
- Database storage is above **400 MB**
- File storage (images) is above **900 MB**

Check in SQL Editor any time:

```sql
-- Total DB size
SELECT pg_size_pretty(pg_database_size(current_database()));

-- Per-table breakdown
SELECT relname AS table,
       pg_size_pretty(pg_total_relation_size(oid)) AS size
FROM pg_class WHERE relkind = 'r'
ORDER BY pg_total_relation_size(oid) DESC
LIMIT 20;
```

---

## Part 8 - Common SQL Reference

**Delete all data for an offboarded client:**

```sql
DELETE FROM online_orders        WHERE tenant_id = 'old-client';
DELETE FROM third_party_orders   WHERE tenant_id = 'old-client';
DELETE FROM pos_orders           WHERE tenant_id = 'old-client';
DELETE FROM kot_tickets          WHERE tenant_id = 'old-client';
DELETE FROM staff_members        WHERE tenant_id = 'old-client';
DELETE FROM staff_attendance     WHERE tenant_id = 'old-client';
DELETE FROM expenses             WHERE tenant_id = 'old-client';
DELETE FROM inventory_items      WHERE tenant_id = 'old-client';
DELETE FROM menu_items           WHERE tenant_id = 'old-client';
DELETE FROM site_config          WHERE tenant_id = 'old-client';
DELETE FROM coin_config          WHERE tenant_id = 'old-client';
-- Then remove their user in: Authentication -> Users
```

**Reset a forgotten admin password via SQL:**

```sql
UPDATE auth.users
SET encrypted_password = crypt('NewPassword123', gen_salt('bf'))
WHERE email = 'admin@shardapalace.in';
```

Or use Dashboard: Authentication -> Users -> click user -> Send password reset email.

---

## Part 9 - Troubleshooting

| Problem | Fix |
|---|---|
| Login says wrong_tenant | User's tenant_id metadata != NEXT_PUBLIC_TENANT_ID. Run the UPDATE SQL in Step 6 |
| Orders alarm doesn't ring | Realtime not enabled - do Step 3 |
| Edge function returns 401 | JWT verification is ON - turn it OFF in Dashboard (Part 3) |
| Electron shows blank white page | `resources/web` folder missing in bundle. Rebuild installer with build-installer script |
| Electron shows offline page | Machine has no internet. Reconnect and reload (Ctrl+R) |
| Electron crashes on Windows | Right-click → Run as Administrator first time. Check Windows Defender |
| Images not saving after upload | Re-run SETUP-COMPLETE-FRESH.sql - storage bucket creation may have failed |
| Row level security error | Re-run SETUP-COMPLETE-FRESH.sql |
| Forward-order not triggering | Database Webhook not set up - see Part 3 |
| Enquiry email not received | `notify-enquiry` webhook not set up, or `SMTP_USER_SHARDA`/`SMTP_PASS_SHARDA` secrets not set in Supabase - see Part 3 |
| AI chat not responding | `chat-ai` not deployed, or GROQ_API_KEY secret missing - see Part 3 |

---

## Key Files Reference

| File | Purpose |
|---|---|
| `supabase/SETUP-COMPLETE-FRESH.sql` | Run once to create everything from scratch |
| `mysharda/.env.local` | Supabase keys - never commit to git |
| `electron-admin/admin-config.json` | Per-customer config: siteName, adminUrl (edit before each build) |
| `electron-admin/build-installer.sh` | Build the desktop installer (2-step: npm install + package) |
| `supabase/functions/webhook-orders/index.ts` | Receives Zomato/Swiggy orders |
| `supabase/functions/forward-order/index.ts` | Sends orders to PetPooja etc. |
| `supabase/functions/chat-ai/index.ts` | AI chatbot — proxies Groq API securely |
| `supabase/functions/notify-enquiry/index.ts` | Emails admin on new enquiry |


---

## Part 10 - Multi-Department Admin Setup

The admin panel supports 6 department types. Each department admin logs in and sees **only their own section** — restaurant admin sees POS/orders, hotel admin sees rooms/calendar, etc.

### Department Types & What They See

| Department value | Can Access |
|---|---|
| `all` | Everything — main superadmin |
| `restaurant` | POS, Sales, Menu, Online Orders, Tables, Enquiries, KOT, Coins, Config, Images |
| `hotel` | Rooms, Enquiries, Calendar, Config, Images |
| `events` | Events, Enquiries, Calendar, Config |
| `travel` | Travel, Enquiries, Config |
| `staff` | Staff, Attendance, Expenses, Inventory, Users |

This filtering is **automatic** — the admin panel reads `department` from the logged-in user's metadata and shows/hides nav items accordingly.

### Step 1 — Create the Department Admin User

**Supabase Dashboard → Authentication → Users → Add user**
- Email: e.g. `restaurant@shardapalace.in`
- Password: set a strong password
- Click **Create user**

Then run this SQL in **SQL Editor** to set their `tenant_id` and `department`:

```sql
UPDATE auth.users
SET raw_user_meta_data = raw_user_meta_data ||
  '{"tenant_id": "sharda", "department": "restaurant"}'::jsonb
WHERE email = 'restaurant@shardapalace.in';
```

Replace `"restaurant"` with: `hotel`, `events`, `travel`, `staff`, or `all`.

> **Tip:** The main admin needs `department: "all"` (or no department field). Only set a specific
> department for restricted staff accounts.

### Step 2 — Set SMTP Secrets for Each Tenant (Supabase Dashboard)

SMTP credentials are set **per tenant** as Edge Function Secrets — never in the database.

**Supabase Dashboard → Edge Functions → (your project) → Secrets → Add secret**

Add one pair per tenant:

| Secret Name | Value |
|---|---|
| `SMTP_USER_SHARDA` | `noreply@shardapalace.in` |
| `SMTP_PASS_SHARDA` | `abcd efgh ijkl mnop` (16-char Gmail App Password) |

The tenant ID is uppercased and hyphens become underscores:
- tenant `sharda` → `SMTP_USER_SHARDA`
- tenant `raj-darbar` → `SMTP_USER_RAJ_DARBAR`

### Step 3 — Configure Per-Department Notification Emails (Admin Panel)

The client does this themselves from their admin panel:
**Admin → Site Configuration → Notifications → Alert Email Addresses**

| Field | Who gets the email |
|---|---|
| Admin Notification Email (main/fallback) | Catches any enquiry type with no specific dept email |
| Hotel Dept Email | Hotel booking enquiries |
| Restaurant Dept Email | Restaurant/banquet enquiries |
| Events Dept Email | Event booking enquiries |
| Travel Dept Email | Travel package enquiries |

Leave a dept field blank to fall back to the main email.

### Step 4 — Enquiry Type Routing (Automatic)

The `enquiry_type` field on the enquiry form controls which email gets the alert:

- `hotel` → `notify_email_hotel`
- `restaurant` → `notify_email_restaurant`
- `event` / `events` → `notify_email_events`
- `travel` → `notify_email_travel`
- anything else → main `notify_email`

The **alarm bell** in the admin sidebar fires for all logged-in admins when any new enquiry arrives. Only the relevant dept admin receives the email.

---

## Part 11 - Room Service & Outside Ordering

### Room Service Orders

Guests staying in a hotel room can order food at:

```
https://yoursite.com/menu/
```

They choose **Room Service** and enter their room number (e.g. `101`). The order arrives in **Admin → Online Orders** with `table_name: "Room 101"` so the kitchen knows it is a room delivery.

### Outside Ordering (No Table Number)

Customers outside the restaurant use the same `/menu/` URL. They choose **Dine In** and leave the table number blank — the field is optional. The order is automatically flagged:

```
[OUTSIDE ORDER — confirm by phone before preparing]
```

The admin sees this note in Online Orders and must call the customer to confirm before the kitchen starts. The customer also sees _"We'll call you to confirm your order."_ on the success screen.

For **Takeaway** and **Delivery** no table number is needed; the customer fills relevant details in the notes field.

### Table QR Codes

Generate QR codes for dine-in tables at **Admin → Menu → Table QR Codes**.

Each QR encodes:

```
https://yoursite.com/menu/?table=T-1
```

When a customer scans the QR, the menu page pre-fills their table number and shows a banner: _"Ordering for Table T-1"_. The table field is locked so it cannot be changed.

Download individual QR images and print them for each table.

---

## Part 12 - OTA Booking Integration (MakeMyTrip, OYO, Booking.com, etc.)

When a guest books through an Online Travel Agency (OTA), that booking automatically appears in **Admin → Bookings** with a coloured source badge (🏨 OYO, ✈️ MMT, etc.).

### How It Works

You deploy the `webhook-bookings` Edge Function once, then give the Webhook URL to each OTA platform's API/extranet. When a booking is made on the platform, they POST details to your URL. The function normalises the data and inserts it into the `enquiries` table with the correct `source` tag.

### Step 1 — Add the Source Column

Run this migration in **Supabase Dashboard → SQL Editor**:

```sql
ALTER TABLE enquiries
  ADD COLUMN IF NOT EXISTS source TEXT NOT NULL DEFAULT 'website';

CREATE INDEX IF NOT EXISTS idx_enquiries_source ON enquiries(source);
```

### Step 2 — Deploy the Edge Function

```bash
supabase functions deploy webhook-bookings
```

The function is at `supabase/functions/webhook-bookings/index.ts` in your project.

### Step 3 — Webhook URLs per Platform

Append `?tenant=<your-tenant-id>&platform=<platform>` to the function URL:

| Platform | URL |
|---|---|
| OYO | `https://<project>.supabase.co/functions/v1/webhook-bookings?tenant=sharda&platform=oyo` |
| MakeMyTrip | `https://<project>.supabase.co/functions/v1/webhook-bookings?tenant=sharda&platform=makemytrip` |
| Goibibo | `https://<project>.supabase.co/functions/v1/webhook-bookings?tenant=sharda&platform=goibibo` |
| Booking.com | `https://<project>.supabase.co/functions/v1/webhook-bookings?tenant=sharda&platform=booking_com` |
| Cleartrip | `https://<project>.supabase.co/functions/v1/webhook-bookings?tenant=sharda&platform=cleartrip` |
| Yatra | `https://<project>.supabase.co/functions/v1/webhook-bookings?tenant=sharda&platform=yatra` |

### Step 4 — Optional: Secure the Endpoint

Set a shared secret and the function will reject calls without it:

```bash
supabase secrets set BOOKING_WEBHOOK_SECRET=my-long-secret-key
```

Pass `?secret=my-long-secret-key` in the webhook URL you give to the OTA.

### Step 5 — Add Platform Links to Your Site (Optional)

You can list your OTA URLs in **Admin → Site Config → Booking Platforms**. This adds clickable "Book on OYO / MakeMyTrip / Booking.com" strips to your Hotel and Travel pages so guests can also book through those platforms directly.

---

## Part 13 - Booking Management (Hotel, Events & Travel)

### Admin → Bookings vs Admin → Enquiries

The admin panel now has **two separate sections**:

| Section | What it shows |
|---|---|
| **Admin → Bookings** | Hotel room bookings, event/venue bookings, travel package bookings |
| **Admin → Enquiries** | General contact messages and restaurant enquiries |

This split keeps your front-desk team focused — the person handling hotel check-ins doesn't need to see restaurant table enquiries.

### The Bookings Page

Open **Admin → Bookings**. You will see:

- **Filter chips** at the top: All / Hotel / Event / Travel, plus status filter (All / Pending / Confirmed / Cancelled)
- **Source filter** to show only OYO or MakeMyTrip bookings, for example
- A **count badge** on the Bookings nav item whenever new unread bookings arrive (amber colour — distinct from the blue Enquiries badge)

Each booking card shows:
- Guest name, phone, email (click to call/email), number of guests, preferred date
- Type icon (🛏 Hotel / 🎉 Event / ✈️ Travel)
- Status badge and OTA source badge if applicable
- Quick-action buttons: WhatsApp · Mark Contacted · ✓ Confirm · ✗ Decline

### The Detail Panel

Click any booking card to open a **slide-in detail panel** on the right:

- Full guest contact info with clickable phone/email
- Complete message the guest sent
- **Admin Notes** textarea — type internal notes (e.g. _"Room 201 reserved, check-in 3pm"_) and click **Save Notes**
- Action buttons: Mark Contacted / Confirm / Decline / WhatsApp / Email
- If the guest provided an email, a note confirms: _"Guest has email — confirmation email will be sent automatically"_

### Accepting or Declining a Booking

1. Click the booking card to open the detail panel.
2. Read the guest's message and check availability.
3. Click **Confirm** (green) or **Decline** (red).
4. If the guest provided an email, they automatically receive a styled confirmation or cancellation email (see below).
5. Add any internal notes before or after the action.

### Automatic Guest Emails on Status Change

When the admin confirms or declines a booking, the `notify-booking-status` Edge Function sends a professional HTML email to the guest — **only if they provided an email address**.

**Confirmed email** — subject: _✅ Hotel Booking Confirmed — Sharda Palace_
- Tells the guest their booking is confirmed
- Shows date, number of guests, booking reference
- Includes a "Contact Us" button with your phone number

**Cancelled email** — subject: _❌ Hotel Booking Update — Sharda Palace_
- Politely informs the guest the booking cannot be accommodated
- Does not expose internal reasons

#### Setup: Deploy the Edge Function

```bash
supabase functions deploy notify-booking-status
```

#### Setup: Create the Database Webhook

In **Supabase Dashboard → Database → Webhooks**:

| Field | Value |
|---|---|
| Name | `booking-status-email` |
| Table | `enquiries` |
| Events | **UPDATE** only |
| Method | POST |
| URL | `https://<project>.supabase.co/functions/v1/notify-booking-status` |
| Headers | `Authorization: Bearer <service-role-key>` |

> **Note:** The service-role key here is used so the Edge Function can call back into your database to read site_config settings. It is stored only in the Supabase Database Webhook config (server-side) — never in the frontend code.

#### SMTP Credentials

The function uses the same Gmail App Password credentials as `notify-enquiry`:

```bash
# Already set? No action needed — reused automatically
supabase secrets set SMTP_USER_SHARDA=noreply@shardapalace.in
supabase secrets set SMTP_PASS_SHARDA=xxxx-xxxx-xxxx-xxxx
```

#### Troubleshooting

Check logs at **Supabase Dashboard → Edge Functions → notify-booking-status → Logs**:

- `"Status unchanged — no email sent"` — the webhook fired but status didn't change (e.g. is_read update). This is normal.
- `"No guest email — skipping"` — guest didn't provide email. Use WhatsApp instead.
- `"SMTP not configured"` — run the `supabase secrets set` commands above.
- `"Status 'contacted' — no email needed"` — only `confirmed` and `cancelled` trigger emails.

### Event Booking Flow (Guest Side)

On the **Events** page (`/events/`), guests can:

1. Click **"Book {Event Type} →"** on any event card (e.g. _"Book Wedding →"_)
2. Or click **"Book {Venue Name} →"** on any venue card
3. A booking modal opens showing which event/venue was selected
4. Guest fills name, phone, email (optional), date, guest count, and message
5. Submission creates an entry in Admin → Bookings with type = `event`

### Quick Actions Without Opening the Panel

The action buttons on each card work without opening the detail panel:
- **WhatsApp** (green) — opens WhatsApp Web with a pre-filled message
- **Phone** icon — marks as _Contacted_ (status changes to blue)
- **✓** — confirms the booking directly
- **✗** — cancels the booking directly
