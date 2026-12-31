# Omnypark Attendance — Cloudflare Workers Deploy & Go-Live Guide

No terminal or coding needed. Everything runs in your browser.

---

## 1. Sync Project to GitHub
In Google AI Studio Build, click the **GitHub** button to push your latest files to your GitHub repository.

## 2. Deploy on Cloudflare Workers (Static Assets — Free Plan)
1. Go to **https://dash.cloudflare.com** → **Workers & Pages** → **Create** → **Import a repository**.
2. Pick your **Omnypark Attendance** GitHub repository.
3. Use these exact build settings:
   - **Build command:** `npm run build`
   - **Deploy command:** `npx wrangler deploy` (Cloudflare reads `wrangler.jsonc` automatically, including SPA fallback `"not_found_handling": "single-page-application"`).
4. Under **Build variables and secrets** (Environment variables during build), add **ONLY** these two public values:
   - `VITE_SUPABASE_URL` = your Supabase Project URL (`https://<project-ref>.supabase.co`, **no extra path**)
   - `VITE_SUPABASE_PUBLISHABLE_KEY` = your Supabase publishable key (`sb_publishable_...`)
   - *(Never put `sb_secret_...` or `QR_HMAC_SECRET` in Cloudflare or GitHub!)*
5. Click **Save and Deploy**.
6. When deployment finishes, copy your live HTTPS URL (for example: `https://omnypark-attendance.<your-subdomain>.workers.dev`).

## 3. Lock Down CORS on Supabase Edge Functions (Recommended Security Step)
1. Open **Supabase Dashboard → Edge Functions → Secrets**.
2. Add a secret named **`ALLOWED_ORIGINS`** with your exact live Cloudflare URL (no trailing slash), for example:
   `https://omnypark-attendance.<your-subdomain>.workers.dev`
3. Wait 10 seconds — all 4 Edge Functions (`manage-users`, `issue-qr-token`, `punch`, `admin-attendance`) will automatically restrict requests to your official app URL!

## 4. Install on Employee Phones (PWA)
- **Android (Chrome):** Open the live Cloudflare URL → tap **Install app** button in the top bar (or menu **⋮ → Add to Home screen / Install app**).
- **iPhone (Safari):** Open the live Cloudflare URL in **Safari** → tap **Install app** (or **Share ↑ → Add to Home Screen → Add**).
- The app opens full-screen with your Omnypark icon!

## 5. Final End-to-End Go-Live Checklist
- [ ] All SQL scripts applied (`001` through `006`, including `006_hr_readonly_lockdown.sql`).
- [ ] All 4 Edge Functions deployed with **Verify JWT with legacy secret = OFF**:
  - `manage-users`
  - `issue-qr-token`
  - `punch`
  - `admin-attendance`
- [ ] `QR_HMAC_SECRET` and `ALLOWED_ORIGINS` set in Supabase Edge Functions → Secrets.
- [ ] Real GPS coordinates and radius saved in **Sites & GPS** for all 4 sites:
  - Souq Extra DIP (OT above 10h, max 2h)
  - Emaar Avigna
  - First Avenue Mall
  - Omnypark Office
- [ ] Admin password updated to a strong private password (not any temporary password).
- [ ] Dedicated Branch QR screens signed in with `branch_screen` accounts (each locked to its own site).
- [ ] HR login tested: sees **Today / Past dates**, **Employees / Employee details** (Active, Late, Overtime, Absent, Sick Leave, Annual Leave), read-only **Sites & GPS**, and **Reports** — cannot see logins, QR admin panel, schedules, deployments, leaves editor, manual edits, audit log, scan log, or backup export.
- [ ] Employee phone punch-in and punch-out verified inside GPS radius (and rejected outside radius / expired QR).
- [ ] Admin manual entry & correction verified (tagged `Manual`, appears in `audit_log`).
- [ ] Excel (`.xlsx`), PDF (`.pdf`), and Admin JSON backup (`.json`) downloads verified.
