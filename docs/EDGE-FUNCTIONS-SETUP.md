# ☁️ Supabase Edge Functions Setup Guide

Two edge functions power the live features of this app.
Both run on Supabase's servers — no backend required on GitHub Pages.

---

## Functions Overview

| Function | What it does | Triggered by |
|---|---|---|
| `chat-ai` | AI chatbot — proxies Groq/Gemini API, reads hotel info from DB per tenant | Browser (ChatBot.tsx) via fetch |
| `notify-enquiry` | Sends email notification when a new enquiry is submitted | Supabase Database Webhook on `enquiries` INSERT |

---

## Step 1 — Install Supabase CLI (if not installed)

```bash
brew install supabase/tap/supabase
```

---

## Step 2 — Link your project

```bash
cd ~/Desktop/OtherTask/sharda_static/mysharda

# Login to Supabase
supabase login

# Link to your project (get project-ref from Supabase Dashboard URL)
# e.g. https://supabase.com/dashboard/project/ydgriludptadkoqkkuwt
supabase link --project-ref YOUR_PROJECT_REF
```

---

## Step 3 — Set Supabase Secrets

Go to **Supabase Dashboard → Your Project → Edge Functions → Manage secrets**
OR run these CLI commands:

### Required secrets (both functions need these)

```bash
supabase secrets set SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
supabase secrets set SUPABASE_SERVICE_ROLE_KEY=eyJhbGci...   # Project Settings → API → service_role key
```

### For `chat-ai` function

```bash
# Primary AI key (free tier, fast)
supabase secrets set GROQ_API_KEY=gsk_YOUR_GROQ_KEY
# Get it from: https://console.groq.com → API Keys → Create

# Optional fallbacks (if Groq is unavailable)
supabase secrets set GOOGLE_AI_API_KEY=AIza...       # console.cloud.google.com
supabase secrets set OPENROUTER_API_KEY=sk-or-...    # openrouter.ai

# Fallback hotel info (used if DB site_config is empty for a tenant)
supabase secrets set DEFAULT_HOTEL_NAME=Sharda Palace
supabase secrets set DEFAULT_PHONE=7303584266
supabase secrets set DEFAULT_WHATSAPP=917303584266
```

### For `notify-enquiry` function

```bash
# Global SMTP fallback (used if tenant hasn't configured their own in Admin → Site Config)
supabase secrets set SMTP_USER=yourgmail@gmail.com
supabase secrets set SMTP_PASS=xxxx-xxxx-xxxx-xxxx   # Gmail App Password (16 chars)
supabase secrets set ADMIN_EMAIL=you@gmail.com        # Where alert emails are sent
```

> **How to get a Gmail App Password:**
> 1. Go to Google Account → Security → 2-Step Verification → Enable it
> 2. Search for "App passwords" in Google Account settings
> 3. Create one → Select app: Mail → Generate
> 4. Copy the 16-character password shown (spaces don't matter, remove them)

---

## Step 4 — Deploy both functions

```bash
# Deploy chat-ai
supabase functions deploy chat-ai

# Deploy notify-enquiry
supabase functions deploy notify-enquiry
```

Expected output for each:
```
Deploying Function chat-ai...
Done: chat-ai deployed. URL: https://YOUR_REF.supabase.co/functions/v1/chat-ai
```

---

## Step 5 — Set up Database Webhook for notify-enquiry

This fires the `notify-enquiry` function every time a new enquiry is submitted.

1. Go to **Supabase Dashboard → Database → Webhooks**
2. Click **Create a new hook**
3. Fill in:
   - **Name:** `on_enquiry_insert`
   - **Table:** `enquiries`
   - **Events:** ✅ INSERT only
   - **Type:** Supabase Edge Functions
   - **Function:** `notify-enquiry`
4. Save

> After this, every contact form submission (from any tenant) will automatically
> email the correct hotel's admin based on the `tenant_id` in the enquiry record.

---

## Step 6 — Update ChatBot.tsx to call the Edge Function

The chatbot must call the Edge Function URL (not the local API route) when deployed on GitHub Pages.

Check [src/components/ChatBot.tsx](../src/components/ChatBot.tsx) — the fetch URL should be:

```ts
const CHAT_URL = process.env.NEXT_PUBLIC_CHAT_FUNCTION_URL
  || 'https://YOUR_REF.supabase.co/functions/v1/chat-ai'
```

Add to `.env.local`:
```env
NEXT_PUBLIC_CHAT_FUNCTION_URL=https://YOUR_PROJECT_REF.supabase.co/functions/v1/chat-ai
```

Add to **GitHub Variables**:
```
NEXT_PUBLIC_CHAT_FUNCTION_URL = https://YOUR_PROJECT_REF.supabase.co/functions/v1/chat-ai
```

> Since all tenants use the same Supabase project, **this URL is the same for every customer**.
> The function detects which tenant by reading `tenant_id` passed in the request body.

---

## How multi-tenant works in Edge Functions

**`chat-ai`:**
- Browser sends `{ messages, tenant_id: 'sharda' }` in POST body
- Function queries `site_config` WHERE `tenant_id = 'sharda'` to get hotel name, phone, address
- Builds AI system prompt with that tenant's info
- Returns AI response

**`notify-enquiry`:**
- Supabase webhook sends the inserted `enquiries` row (which has `tenant_id`)
- Function reads `enquiry.tenant_id` to know which tenant this is for
- Queries `site_config` WHERE `tenant_id = enquiry.tenant_id` to get SMTP + notify_email
- Sends email to that tenant's configured admin email

---

## Per-tenant email config (no code changes needed)

Each tenant configures their own email settings via **Admin → Site Config → Notifications**:

| Config key | What it is | Example |
|---|---|---|
| `notify_email` | Where alert emails are sent | `manager@rajdarbar.com` |
| `smtp_user` | Gmail FROM address | `noreply@rajdarbar.com` |
| `smtp_pass` | Gmail App Password | `xxxx xxxx xxxx xxxx` |

If a tenant hasn't set these, the function falls back to the global `SMTP_USER`, `SMTP_PASS`, `ADMIN_EMAIL` Supabase secrets.

---

## Verify deployment

Test `chat-ai` directly:
```bash
curl -X POST https://YOUR_REF.supabase.co/functions/v1/chat-ai \
  -H "Content-Type: application/json" \
  -H "apikey: YOUR_ANON_KEY" \
  -d '{"messages":[{"role":"user","content":"hello"}],"tenant_id":"sharda"}'
```

Expected response:
```json
{ "message": "Namaste! 🙏 Welcome to Sharda Palace..." }
```

---

## All Supabase Secrets — Quick Reference

| Secret Name | Required | Used by | Where to get it |
|---|---|---|---|
| `SUPABASE_URL` | ✅ Yes | both | Supabase Dashboard → Project Settings → API |
| `SUPABASE_SERVICE_ROLE_KEY` | ✅ Yes | both | Supabase Dashboard → Project Settings → API → service_role |
| `GROQ_API_KEY` | ✅ Yes | chat-ai | https://console.groq.com → API Keys |
| `GOOGLE_AI_API_KEY` | Optional | chat-ai | Google Cloud Console |
| `OPENROUTER_API_KEY` | Optional | chat-ai | https://openrouter.ai |
| `DEFAULT_HOTEL_NAME` | Recommended | chat-ai | Your hotel name (e.g. `Sharda Palace`) |
| `DEFAULT_PHONE` | Recommended | chat-ai | Phone without country code (e.g. `7303584266`) |
| `DEFAULT_WHATSAPP` | Recommended | both | With country code (e.g. `917303584266`) |
| `SMTP_USER` | Recommended | notify-enquiry | Gmail address |
| `SMTP_PASS` | Recommended | notify-enquiry | Gmail App Password (16 chars) |
| `ADMIN_EMAIL` | Recommended | notify-enquiry | Your email for fallback notifications |

> **Tip:** `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` may already be auto-injected by
> Supabase into edge functions. Try deploying without them first — if functions error, add them.
