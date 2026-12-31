# Omnypark Attendance

Employee attendance tracking web app built with React, Vite, TypeScript, Tailwind CSS, and Supabase (PostgreSQL, Auth, Row Level Security, and Edge Functions). Hosted as a static single-page app on Cloudflare Workers.

## Stack

- **Front-end:** React 19 + Vite + TypeScript + Tailwind CSS v4 (PWA-ready)
- **Backend / Database:** Supabase Free Plan (PostgreSQL + Auth + RLS + Edge Functions)
- **API Keys:** Supabase publishable key (`sb_publishable_...`) in the browser; secret key (`sb_secret_...`) and HMAC secret strictly inside Supabase Edge Function Secrets
- **Hosting:** Cloudflare Workers static assets (`wrangler.jsonc` with SPA routing)
- **Libraries:** `html5-qrcode`, `qrcode`, `exceljs`, `jspdf`, `jspdf-autotable`
- **Time zone:** `Asia/Dubai`

## Folder Structure

```text
├── public/                 # Static icons and PWA manifest (added in Phase 8)
├── src/
│   ├── components/         # Shared UI components
│   ├── hooks/              # React hooks (e.g. useDubaiClock)
│   ├── lib/                # Supabase client, config constants, time helpers
│   ├── types/              # TypeScript domain models
│   ├── App.tsx             # Main app entry screen
│   ├── index.css           # Tailwind CSS v4 theme and base styles
│   └── main.tsx            # React mount entry
├── supabase/
│   ├── sql/                # Numbered SQL files to run in order in Supabase SQL Editor
│   └── functions/          # Self-contained Edge Function files to paste in Dashboard
├── .env.example            # Public environment variable names (no secrets)
├── PROGRESS.md             # Living build state so work can continue in a new chat
└── wrangler.jsonc          # Cloudflare Workers static assets config (SPA routing)
```

## Public Environment Variables (Cloudflare & Local Build)

Set these **only** as public build variables (never put `sb_secret_...` or `QR_HMAC_SECRET` in front-end code or GitHub):

- `VITE_SUPABASE_URL` — Project URL from Supabase Dashboard -> Settings -> API / Data API
- `VITE_SUPABASE_PUBLISHABLE_KEY` — Publishable key (`sb_publishable_...`) from Supabase Dashboard -> Settings -> API Keys
- `VITE_APP_TIMEZONE` — `Asia/Dubai`

## Key Business Rules

- **Sites (initial 4):** Souq Extra DIP, Emaar Avigna, First Avenue Mall, Omnypark Office
- **Night shifts:** Belong to the date the shift starts
- **Time before shift start:** Does not count toward worked hours
- **Worked hours cap:** Capped at scheduled shift end (configurable in `settings` table)
- **Late:** More than 10 minutes after shift start (configurable in `settings`)
- **Early departure:** Any punch out before shift end (0 min grace by default, configurable)
- **Half day:** Worked less than 50% of scheduled shift (configurable)
- **Overtime:** Souq Extra DIP only — hours worked above 10, max 2 hours per shift
- **Missing punch out:** Open punch older than 6 hours past shift end (fallback 16 hours)
- **Public holidays:** Added manually by Admin
- **Security:** Browser can never insert or update attendance directly; all checks run server-side inside Edge Functions
