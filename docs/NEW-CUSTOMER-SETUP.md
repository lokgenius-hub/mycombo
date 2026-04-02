# 🏨 New Customer Setup Guide

How to create a new hotel/restaurant frontend from the same codebase.
**First test locally → then move to GitHub.**

---

## Overview

Every customer gets their own copy of this codebase. The entire customization
is just **environment variables** — same code, isolated data via `tenant_id`.

```
mysharda/          ← Sharda Palace (original)
rajdarbar/         ← Raj Darbar Restaurant (copy)
greenpark/         ← Green Park Hotel (another copy)
```

All three point to the **same Supabase project**. Data is separated by `tenant_id`.

---

## What type of app do you want to create?

Everything is controlled by the `NEXT_PUBLIC_FEATURES` environment variable.
You don't write any new code — just set the features list.

### 🍽️ Restaurant-only app (e.g. Raj Darbar)

```env
NEXT_PUBLIC_FEATURES=restaurant,menu,pos,coins,gallery,blog
```

| What the customer gets | What is hidden |
|---|---|
| Home page | Hotel rooms page |
| Menu page | Events / banquet page |
| Restaurant info page | Travel packages page |
| Blog | Room availability checker |
| Gallery | |
| POS system in admin | |
| Loyalty coins in admin | |
| Enquiry form (type = restaurant/general) | |

---

### 🏨 Full hotel app (e.g. Sharda Palace, Green Park Hotel)

```env
NEXT_PUBLIC_FEATURES=hotel,events,travel,restaurant,menu,pos,coins,gallery,blog
```

| What the customer gets |
|---|
| Everything — all pages, all admin modules |

---

### 🏨 Hotel without restaurant (just rooms + events)

```env
NEXT_PUBLIC_FEATURES=hotel,events,gallery,blog
```

---

### All available feature flags

| Flag | What it shows |
|---|---|
| `hotel` | Rooms page + availability checker in admin |
| `events` | Events/banquet page |
| `travel` | Travel packages page + admin |
| `restaurant` | Restaurant info page |
| `menu` | Menu page + menu management in admin |
| `blog` | Blog page + blog management in admin |
| `pos` | POS billing system in admin |
| `coins` | Loyalty coins module in admin |
| `gallery` | Gallery page + image management in admin |

---

## How to change the visual look per customer

Each customer's site gets its own colour scheme — set in `.env.local` (local) and GitHub Variables (production). No code changes needed.

```env
# ── Theme colours ─────────────────────────────────────────────
# ⚠️  NO inline comments after values — .env files don't support them!
# Wrong:  NEXT_PUBLIC_PRIMARY_COLOR=#e63946   # red       ← BREAKS the value
# Right:  NEXT_PUBLIC_PRIMARY_COLOR=#e63946               ← correct

NEXT_PUBLIC_PRIMARY_COLOR=#e63946
NEXT_PUBLIC_PRIMARY_LIGHT=#ff8fa3
NEXT_PUBLIC_BG_COLOR=#1a0808
NEXT_PUBLIC_CARD_COLOR=#2a1010
```

> Use the preset table below to pick colors for each customer. Copy exactly — no `# comments` after the value.

### Ready-made colour presets

| Business type | PRIMARY_COLOR | PRIMARY_LIGHT | BG_COLOR | CARD_COLOR |
|---|---|---|---|---|
| **Sharda Palace** (gold/dark — default) | `#c9a84c` | `#f5d78e` | `#0f0f23` | `#1a1a2e` |
| **Restaurant** (red/warm dark) | `#e63946` | `#ff8fa3` | `#1a0808` | `#2a1010` |
| **Nature resort** (green) | `#2d9e4f` | `#7ccf92` | `#0a1a0f` | `#0f2415` |
| **Corporate hotel** (blue) | `#2563eb` | `#93c5fd` | `#0a0f1a` | `#111827` |
| **Royal heritage** (purple) | `#7c3aed` | `#c4b5fd` | `#0f0a1a` | `#1a1028` |

> **These 4 env vars change everything**: page background, sidebar, buttons,
> scrollbar, shimmer text, gold glow effects — all via CSS variables.

---

## Superadmin — manage all customers from one login

### How it works

| User type | `tenant_id` in DB | Can manage |
|---|---|---|
| **Superadmin** (you) | `NULL` | All tenants — has a tenant switcher in the admin sidebar |
| **Tenant admin** (e.g. Raj Darbar staff) | `'raj-darbar'` | Only their own tenant |

### Step 1 — Run the migration

Run [supabase/migration-superadmin.sql](../supabase/migration-superadmin.sql) in Supabase SQL Editor.

Then set your own account as superadmin:
```sql
-- Replace with your actual admin username
UPDATE admin_users SET tenant_id = NULL WHERE username = 'your_username';
```

### Step 2 — How to create admin users for each tenant

#### 2a — Generate a password hash (run this in your Mac terminal)

```bash
node -e "
const {createHash, randomBytes} = require('crypto');
const password = 'YOUR_PASSWORD_HERE';   // ← change this
const salt = randomBytes(16).toString('hex');
const hash = createHash('sha256').update(salt + password).digest('hex');
console.log(salt + ':' + hash);
"
```

Copy the output — it looks like:
```
01f3ac702563476ec5f22dae5efdd22a:ba570bbfa899f5a52c15b50959cb48f766dd89e984d9f81bffb004c4d3da10fa
```

#### 2b — Run this SQL in Supabase SQL Editor

Go to **Supabase Dashboard → SQL Editor → New query** and paste:

```sql
-- ══════════════════════════════════════════════════════════════
-- CREATE ADMIN USER FOR A NEW TENANT
-- Run after generating the hash with the node command above
-- ══════════════════════════════════════════════════════════════

-- 1. Tenant admin (can only manage their own tenant)
INSERT INTO admin_users (username, display_name, password_hash, role, is_active, tenant_id)
VALUES (
  'rajdarbar_admin',           -- login username (must be unique across all tenants)
  'Raj Darbar Manager',        -- display name shown in admin header
  'PASTE_HASH_HERE',           -- output from the node command above
  'admin',                     -- role: admin / manager / staff / waiter
  true,                        -- is_active: true = can log in
  'raj-darbar'                 -- ← must match NEXT_PUBLIC_TENANT_ID exactly
);
```

#### 2c — Create YOUR superadmin account (do this once for yourself)

```sql
-- ══════════════════════════════════════════════════════════════
-- CREATE SUPERADMIN (can manage ALL tenants)
-- tenant_id = NULL means superadmin
-- ══════════════════════════════════════════════════════════════

-- Step 1: Insert the superadmin user
INSERT INTO admin_users (username, display_name, password_hash, role, is_active, tenant_id)
VALUES (
  'superadmin',            -- your login username
  'Super Admin',           -- display name
  'PASTE_HASH_HERE',       -- hash of your chosen password
  'superadmin',
  true,
  NULL                     -- NULL = superadmin (access to all tenants)
);

-- Step 2: OR if you already have an existing account, just promote it:
UPDATE admin_users
SET tenant_id = NULL, role = 'superadmin'
WHERE username = 'your_existing_username';
```

> **Login URL for superadmin:** Use any tenant's admin panel login page, e.g.
> `http://localhost:3000/admin/login` or `http://localhost:3002/admin/login`.
> Superadmin can log into any deployment — the tenant switcher will appear in the sidebar.

#### Roles reference

| Role | What they can do |
|---|---|
| `superadmin` | Everything — all tenants, all modules |
| `admin` | Everything for their own tenant |
| `manager` | View + edit, but no user management |
| `staff` | POS, orders, basic data |
| `waiter` | POS only |

### Step 3 — How the tenant switcher works

When you (superadmin) log in, the admin sidebar shows a **tenant switcher dropdown** below the hotel name. Click it to see all tenants. Select one to switch — all admin data (menu, enquiries, rooms, orders) immediately switches to that tenant. You stay logged in; only the active tenant context changes.

> Regular tenant admins never see this dropdown. They can only access their own data.

### Security rules

- A tenant admin from `'raj-darbar'` cannot log in to the `'sharda'` deployment — the login API enforces this: `tenant_id` in their record must match `NEXT_PUBLIC_TENANT_ID` of the server.
- Superadmin (`tenant_id = NULL`) can log in to any deployment.
- All admin API routes use `getActiveTenantId()` from session — superadmin's active tenant is always respected.

---

## Step 1 — Copy the codebase locally

```bash
# Go to the folder that contains mysharda
cd ~/Desktop/OtherTask/sharda_static

# Copy the project — EXCLUDING node_modules and .next (they must be reinstalled fresh)
rsync -a --exclude='node_modules' --exclude='.next' --exclude='.git' mysharda/ rajdarbar/

# Enter the new folder
cd rajdarbar

# Install dependencies fresh (do NOT copy node_modules — it corrupts)
npm install

# Start fresh git history
git init
git add .
git commit -m "Initial: Raj Darbar frontend"
```

> ⚠️ **Why not `cp -r`?**
> Using `cp -r` copies `node_modules` too — those binaries are platform-specific and
> break when copied. Always use `rsync` with excludes, then run `npm install` fresh.

---

## Step 2 — Create the local environment file

```bash
# Inside the rajdarbar folder
cp .env.local.example .env.local   # if example exists, else create new
```

Open `.env.local` and set these values:

```env
# ── Tenant Identity ──────────────────────────────────────────
NEXT_PUBLIC_TENANT_ID=raj-darbar

# ── Property Name ────────────────────────────────────────────
# This name appears in: page title, chatbot greeting, email notifications, admin header
NEXT_PUBLIC_HOTEL_NAME=Raj Darbar Restaurant

# ── Supabase (same project as Sharda) ────────────────────────
NEXT_PUBLIC_SUPABASE_URL=https://xxxxxxxxxxxx.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJh...

# ── Service Role Key (LOCAL DEV ONLY) ────────────────────────
# Required so admin API routes (/api/admin/...) can bypass RLS
# when running npm run dev on your machine.
# NOT needed in GitHub Actions — static export doesn't run API routes.
# Get it from: Supabase Dashboard → Project Settings → API → service_role
SUPABASE_SERVICE_ROLE_KEY=eyJh...

# ── Features (enable only what this customer uses) ────────────
# Restaurant only:
NEXT_PUBLIC_FEATURES=restaurant,menu,blog,pos,coins,gallery

# Full hotel (uncomment this, comment above):
# NEXT_PUBLIC_FEATURES=hotel,events,travel,restaurant,menu,blog,pos,coins,gallery

# ── Contact Details (fallback for chatbot & email) ────────────
NEXT_PUBLIC_HOTEL_PHONE=9876543210
NEXT_PUBLIC_HOTEL_WHATSAPP=919876543210
NEXT_PUBLIC_HOTEL_ADDRESS=Main Road, Your City

# ── Site URL (for local testing) ─────────────────────────────
NEXT_PUBLIC_SITE_URL=http://localhost:3001
```

> **Feature flags explained:**
> | Flag | Shows |
> |---|---|
> | `hotel` | Rooms page, room booking checker |
> | `events` | Events/banquet page |
> | `travel` | Travel packages page |
> | `restaurant` | Restaurant page |
> | `menu` | Menu page |
> | `blog` | Blog page |
> | `pos` | POS system in admin |
> | `coins` | Loyalty coins in admin |
> | `gallery` | Gallery page |

---

## Step 3 — Run one-time Supabase seed for this tenant

Open your **Supabase SQL Editor** (same project) and run:

```sql
-- 1. Loyalty coin settings for this tenant
INSERT INTO coin_config (tenant_id, spend_per_coin, coin_value, min_redeem)
VALUES ('raj-darbar', 100, 1, 10)
ON CONFLICT (tenant_id) DO NOTHING;

-- 2. Restaurant tables (adjust to match actual layout)
INSERT INTO restaurant_tables (tenant_id, name, capacity) VALUES
  ('raj-darbar', 'T-1', 2),
  ('raj-darbar', 'T-2', 2),
  ('raj-darbar', 'T-3', 4),
  ('raj-darbar', 'T-4', 4),
  ('raj-darbar', 'T-5', 6),
  ('raj-darbar', 'VIP-1', 4)
ON CONFLICT DO NOTHING;

-- 3. Create an admin login for this tenant's staff
-- (Do this from the admin panel after first login, OR run here)
-- The admin_users table is shared — just make sure username is unique
```

---

## Step 4 — Start the dev server on a different port

Each customer runs on a **different port** so you can test multiple at once:

```bash
# Terminal 1 — Sharda Palace (original)
cd ~/Desktop/OtherTask/sharda_static/mysharda
npm run dev          # runs on http://localhost:3000

# Terminal 2 — Raj Darbar
cd ~/Desktop/OtherTask/sharda_static/rajdarbar
npm run dev -- -p 3002   # runs on http://localhost:3002

# Terminal 3 — Green Park (if testing a third)
cd ~/Desktop/OtherTask/sharda_static/greenpark
npm run dev -- -p 3003   # runs on http://localhost:3003
```

> **Note:** Port 3001 may already be in use. If you get `EADDRINUSE` error, try the next port (3002, 3003, etc.).

Now open both in browser — they look the same until you customize them.

---

## Step 5 — Customize branding via Admin panel

1. Open `http://localhost:3001/admin`
2. Log in with admin credentials
3. Go to **Site Config** page
4. Update:
   - Hotel/Restaurant name
   - Phone, email, address
   - Google Maps embed URL
   - Social media links
   - Taglines and about text (on each page via inline edit)
5. Go to **Images** page → upload logo, hero photos, gallery

All changes are stored in `site_config` with `tenant_id = 'raj-darbar'` — completely separate from Sharda's config.

---

## Step 6 — Test data isolation

Open both sites side by side and verify:

```
http://localhost:3000/menu   ← Shows Sharda's menu only
http://localhost:3002/menu   ← Shows Raj Darbar's menu only (empty until you add items)
```

Add a menu item in Raj Darbar's admin → it must NOT appear on Sharda's site. ✅

Submit an enquiry on Raj Darbar's contact form → it must appear only in Raj Darbar's admin enquiries. ✅

---

## Step 7 — Move to GitHub (when ready)

```bash
cd ~/Desktop/OtherTask/rajdarbar

# Create a new GitHub repo via github.com (e.g. rajdarbar-site)
# Then push:
git remote add origin https://github.com/yourusername/rajdarbar-site.git
git push -u origin main
```

### 7a — Enable GitHub Pages

GitHub repo → **Settings → Pages → Source → GitHub Actions**

### 7b — Add Repository Variables (public values, not sensitive)

GitHub repo → **Settings → Secrets and Variables → Actions → Variables tab → New repository variable**

| Variable Name | Example Value | Notes |
|---|---|---|
| `NEXT_PUBLIC_TENANT_ID` | `raj-darbar` | ⚠️ Must be unique per customer — this is the most important one |
| `NEXT_PUBLIC_BASE_PATH` | `/rajdarbar-site` | Must match your GitHub repo name (used in URLs) |
| `NEXT_PUBLIC_FEATURES` | `restaurant,menu,blog,pos,coins,gallery` | Comma-separated, no spaces |
| `NEXT_PUBLIC_HOTEL_NAME` | `Raj Darbar Restaurant` | ⚠️ Required — page titles, chatbot greeting, email notifications, admin header |
| `NEXT_PUBLIC_HOTEL_PHONE` | `9876543210` | Used as fallback in AI chatbot (local dev only) |
| `NEXT_PUBLIC_HOTEL_WHATSAPP` | `919876543210` | With country code, no `+` |
| `NEXT_PUBLIC_HOTEL_ADDRESS` | `Main Road, City` | For reference |
| `NEXT_PUBLIC_HOTEL_EMAIL` | `info@rajdarbar.com` | For reference |
| `NEXT_PUBLIC_SITE_URL` | `https://yourusername.github.io/rajdarbar-site` | Your GitHub Pages URL |

> ℹ️ **NEXT_PUBLIC_HOTEL_PHONE / WHATSAPP** are used only as fallbacks when the AI chatbot
> runs locally (`npm run dev`). On GitHub Pages (static export) the `/api/chat` route
> doesn't run at all — the chatbot calls your Supabase Edge Function directly.

### 7c — Add Repository Secrets (encrypted)

GitHub repo → **Settings → Secrets and Variables → Actions → Secrets tab → New repository secret**

| Secret Name | Where to get it | Notes |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase → Project Settings → API | Stored as Secret ✅ (safe either way) |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase → Project Settings → API → `anon public` key | Stored as Secret ✅ (safe either way) |

> **Why no `SUPABASE_SERVICE_ROLE_KEY` in GitHub?**
> Because GitHub Pages is a **static export** — no server runs in production, so the
> service role key is never needed. Keep the service role key ONLY in:
> - Your local `.env.local` file (for `npm run dev`)
> - Supabase Edge Functions (Supabase Dashboard → Edge Functions → Secrets)
>
> Never put the service role key in GitHub — this is the correct, secure approach. ✅

### 7d — Verify your GitHub Actions workflow uses these

Open `.github/workflows/deploy.yml` (or similar) and confirm the `env:` block includes:

```yaml
env:
  NEXT_PUBLIC_TENANT_ID: ${{ vars.NEXT_PUBLIC_TENANT_ID }}
  NEXT_PUBLIC_BASE_PATH: ${{ vars.NEXT_PUBLIC_BASE_PATH }}
  NEXT_PUBLIC_FEATURES: ${{ vars.NEXT_PUBLIC_FEATURES }}
  NEXT_PUBLIC_HOTEL_NAME: ${{ vars.NEXT_PUBLIC_HOTEL_NAME }}
  NEXT_PUBLIC_HOTEL_PHONE: ${{ vars.NEXT_PUBLIC_HOTEL_PHONE }}
  NEXT_PUBLIC_HOTEL_WHATSAPP: ${{ vars.NEXT_PUBLIC_HOTEL_WHATSAPP }}
  NEXT_PUBLIC_HOTEL_ADDRESS: ${{ vars.NEXT_PUBLIC_HOTEL_ADDRESS }}
  NEXT_PUBLIC_HOTEL_EMAIL: ${{ vars.NEXT_PUBLIC_HOTEL_EMAIL }}
  NEXT_PUBLIC_SITE_URL: ${{ vars.NEXT_PUBLIC_SITE_URL }}
  NEXT_PUBLIC_SUPABASE_URL: ${{ secrets.NEXT_PUBLIC_SUPABASE_URL }}
  NEXT_PUBLIC_SUPABASE_ANON_KEY: ${{ secrets.NEXT_PUBLIC_SUPABASE_ANON_KEY }}
  # NO SUPABASE_SERVICE_ROLE_KEY here — static export never needs it ✅
```

> Note: `vars.` = repository Variables tab, `secrets.` = repository Secrets tab.

### Summary: Variables vs Secrets (your actual setup)

| | Variables | Secrets |
|---|---|---|
| **Visible after saving?** | Yes | No (encrypted) |
| **Use for** | Tenant ID, features, hotel name/phone/address | Supabase URL, Anon key |
| **Service role key?** | ❌ Never | ❌ Not needed — static site |
| **Where does service role key live?** | `.env.local` (local dev only) + Supabase Edge Function secrets | |

---

## Quick Reference: What changes per customer

| What | Where | How |
|---|---|---|
| Tenant ID | `.env.local` | `NEXT_PUBLIC_TENANT_ID=raj-darbar` |
| Features shown | `.env.local` | `NEXT_PUBLIC_FEATURES=restaurant,menu,pos` |
| Name, phone, address | Admin → Site Config | Via admin panel |
| Logo, hero images | Admin → Images | Via admin panel |
| Menu items | Admin → Menu | Via admin panel |
| Restaurant tables | Supabase SQL | One-time seed INSERT |
| Coin earn/redeem rates | Supabase SQL or Admin → Coins | Per tenant |
| All enquiries, orders, rooms | Supabase | Isolated by `tenant_id` automatically |

---

## Folder naming convention (recommended)

```
~/Desktop/OtherTask/sharda_static/
  mysharda/      ← Sharda Palace (original) → http://localhost:3000
  rajdarbar/     ← Raj Darbar Restaurant   → http://localhost:3002
  greenpark/     ← Green Park Hotel        → http://localhost:3003
  lakeview/      ← Lake View Resort        → http://localhost:3004
```

All customer folders live **inside** `sharda_static/`. Keep each customer folder separate. Never share `.env.local` files between them.

---

## Common mistakes to avoid

❌ **Don't** use `cp -r` to copy the project — it copies `node_modules` too, which corrupts the new install. Always use `rsync --exclude='node_modules'` then run `npm install` fresh.

❌ **Don't** add inline comments after `.env` values — `.env` files do NOT support them. The comment becomes part of the value and breaks it silently:
```env
# WRONG — CSS will receive "#e63946   # red accent" as the color value:
NEXT_PUBLIC_PRIMARY_COLOR=#e63946   # red accent

# CORRECT — value only, no comment:
NEXT_PUBLIC_PRIMARY_COLOR=#e63946
```

❌ **Don't** use the same `NEXT_PUBLIC_TENANT_ID` for two customers — they will see each other's data.

❌ **Don't** run `schema.sql` again on an existing database — it will fail on duplicate tables. Use `migration-add-tenant-id.sql` for existing DBs.

❌ **Don't** put `SUPABASE_SERVICE_ROLE_KEY` in GitHub — it is only needed in `.env.local` for local dev.

❌ **Don't** forget `NEXT_PUBLIC_HOTEL_NAME` — without it the site title, chatbot greeting, and emails all say "Sharda Palace" regardless of which customer it is.

✅ **Do** add `NEXT_PUBLIC_HOTEL_NAME=Sharda Palace` to your **existing Sharda Palace GitHub repo** too — now that the code reads from this variable, it must be set there as well.

✅ **Do** run the seed SQL (coin_config + restaurant_tables) for every new tenant before first use.

✅ **Do** test locally on separate ports before pushing to GitHub.
