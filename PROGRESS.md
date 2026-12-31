# Progress Tracker

Use this file to resume work smoothly in a new chat.

## Current Status

- **Current Phase:** Phase 6 built — live dashboard (with previous dates), Employee Details Dashboard, Advance Deployments, Schedules editor, Leaves & Holidays, editable Settings, Manual entries & immutable Audit Log (`admin-attendance` Edge Function)
- **Last Updated:** 2026-12-30

## Design System & UI Notes

- **Canvas & Palette:** Timeless clean SaaS palette — soft neutral canvas (`#F8F9FA`), pure crisp white cards and sidebar (`#FFFFFF`) with hairline borders (`#E5E7EB`), deep graphite ink (`#111827`), restrained forest emerald action accent (`#047857`), and matte obsidian Branch QR kiosk (`#111111`). Original yellow/blue Omnypark logo stands out cleanly on pure white.
- **Typography:** Clean, balanced professional weights — `Plus Jakarta Sans` (600–800 display), `DM Sans` (400–700 body/tables), `JetBrains Mono` (500–700 with `tabular-nums` for clocks, shift times, counts).
- **Logo:** Original unmodified `public/assets/aistudio/LOGO_cc7a7fae.png` (1072 × 372 px) displayed large with crisp rendering on clean white plates.
- **Site Indicators:** Quiet colored dot per site — Souq Extra DIP (amber), Emaar Avigna (violet), First Avenue Mall (emerald), Omnypark Office (zinc).
- **Preview Catalog:** `src/data/seedCatalog.ts` holds only the real 4 sites and 14 employees/schedules from the specification (no fabricated attendance punches).

## Confirmed Design & Rule Decisions

1. **Saturday double shift (Withanage):** Admin can also manage exceptions manually. System keeps `duplicate_scan_seconds = 120` in `settings`, while allowing a punch-in immediately after a punch-out when a new shift starts within `consecutive_shift_window_hours = 2` so Withanage's Saturday 07:00 changeover works seamlessly.
2. **Worked hours & overtime:** `effective_in = max(punch_in, shift_start)`. `effective_out = min(punch_out, shift_end)` when `cap_worked_at_shift_end = true` (default). On **Souq Extra DIP** only, hours above `10` (max `2` OT hours) count as overtime. All other sites have `0` overtime.
3. **Late / Early departure grace:** `late_grace_minutes = 10`, `early_departure_grace_minutes = 0`. Both live in the `settings` table so Admin can adjust them.
4. **Missing punch out cutoff:** `missing_punch_out_hours_after_shift_end = 6` (with `16` hour fallback when no shift end is available).
5. **Initial seed scope:** 4 sites (`Souq Extra DIP`, `Emaar Avigna`, `First Avenue Mall`, `Omnypark Office`) and 14 named employees (13 standard + Withanage reliever) with lowercase usernames mapped internally to `@omnypark.internal`. Admin adds any additional sites/staff later.
6. **Public holidays & HR scope:** Public holidays are added manually by Admin (no hardcoded holidays). HR has read-only access to attendance, Employee Details Dashboard, audit log, and monthly Excel/PDF reports. Admin alone can edit records and export full JSON backups.
7. **Manual attendance entries (Office visits & lost/damaged phones):** Omnypark Office attendance (e.g., Operations Manager doing direct visits) and staff with lost/damaged phones will be entered/updated manually by Admin for a single day or date range with a required reason, flagged clearly as `Manual`, and automatically recorded in the immutable audit log.
8. **Previous dates & custom date ranges:** Admin and HR can view attendance for any previous date on the main dashboard (`Today` / `Yesterday` / date picker), switch to any previous month inside the Employee Details Dashboard, and filter/export Reports across any custom date range (`From` / `To`, `Last 7 days`, `This month`, `Last month`).
9. **Advance deployments & QR acceptance:** Admin can deploy any employee to another site in advance by choosing employee, target site, date range, and shift start/end times. On those dates, the server-side punch Edge Function automatically prioritizes the deployment over the normal weekly schedule — accepting the deployed site's QR token and GPS radius (including night shifts that finish the next morning), applying Souq Extra DIP overtime if deployed there, and showing the actual site worked in reports.

## Phases Checklist

- [x] **Phase 1:** Project setup, folder structure, packages, Cloudflare `wrangler.jsonc`, `README.md`, `PROGRESS.md`, and clean professional UI preview system
- [x] **Phase 2:** Database tables, Row Level Security, seed data (`001`–`004` SQL files) + first Admin setup (confirmed by user)
- [x] **Phase 3:** Login, forced first-login password change, roles, and employee management Edge Function (`manage-users`) — verified by user (accounts created!)
- [x] **Phase 4:** Branch QR screen (`LiveBranchWorkspace` + Admin `Branch QRs` viewer) and HMAC token Edge Function (`issue-qr-token`) — verified working
- [x] **Phase 5:** Phone QR scanning (`html5-qrcode`), GPS radius check, Sites GPS editor, and server-side punch Edge Function (`punch`) — **verified working on phone!**
- [ ] **Phase 6 (code ready — waiting for user deploy & test):** Calculations engine, live dashboard (previous dates), Employee Details Dashboard, manual entries (`admin-attendance`), audit log, leaves, holidays, deployments, schedules editor, editable settings
- [ ] **Phase 7:** Monthly Excel & PDF reports + Admin full backup export
- [ ] **Phase 8:** PWA install-to-phone support, Cloudflare deployment, and full test checklist

## Supabase SQL Files

- [x] `supabase/sql/001_schema.sql` — Applied in Supabase SQL Editor
- [x] `supabase/sql/002_rls_policies.sql` — Applied in Supabase SQL Editor
- [x] `supabase/sql/003_seed_data.sql` — Applied in Supabase SQL Editor
- [x] `supabase/sql/004_create_first_admin.sql` — Applied after creating `admin@omnypark.internal`
- [x] `supabase/sql/005_grants.sql` — Applied (Admin console loaded live data!)

## Supabase Edge Functions

- [x] `manage-users` (`supabase/functions/manage-users/index.ts`) — Deployed & verified live
- [x] `issue-qr-token` (`supabase/functions/issue-qr-token/index.ts`) — Deployed & verified live
- [x] `punch` (`supabase/functions/punch/index.ts`) — Deployed & verified live on phone!
- [ ] `admin-attendance` (`supabase/functions/admin-attendance/index.ts`) — **Phase 6**, pending deploy (turn OFF "Verify JWT with legacy secret")

## Supabase Secrets Configured by User

- [x] `QR_HMAC_SECRET` — Phase 4 & 5 shared HMAC signing/verification secret
- [ ] `ALLOWED_ORIGINS` — Recommended before go-live (comma-separated Cloudflare Workers URLs)
- Note: Always use Supabase new `sb_publishable_...` and `sb_secret_...` keys (never legacy `anon` / `service_role`).
