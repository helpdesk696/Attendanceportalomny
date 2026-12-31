# Supabase Edge Functions

Each Edge Function lives here as a **single, complete, self-contained file** so you can paste it directly into the Supabase Dashboard without installing any terminal tools.

## Functions

1. **`manage-users`** (`supabase/functions/manage-users/index.ts`) — **Phase 3**
   - Handles first-login password changes (`change_own_password`) for any active signed-in user.
   - Handles Admin-only account actions: `create_user`, `reset_password`, `set_active`, `update_user`.
   - Validates caller JWT server-side, checks `profiles.role = 'admin'` and `is_active = true`, never logs passwords, and writes every change to the immutable `audit_log`.
   - **Recommended secrets** (Supabase Dashboard -> Edge Functions -> Secrets):
     - `OMNYPARK_SECRET_KEY`: Your `sb_secret_...` key from Settings -> API Keys (needed only if Supabase does not auto-inject `SUPABASE_SECRET_KEY`).
     - `ALLOWED_ORIGINS`: Comma-separated list of your live web app URL(s) (e.g., `https://omnypark-attendance.yourname.workers.dev`).

2. **`issue-qr-token`** (`supabase/functions/issue-qr-token/index.ts`) — **Phase 4**
   - Generates HMAC-SHA256 signed rotating QR tokens (valid 45 seconds, refreshed every 30 seconds by default from `settings`).
   - Strictly locks `branch_screen` logins to their own `assigned_site_id`; allows `admin` to view any active site QR.
   - **Required secret**: `QR_HMAC_SECRET` (random string, 24+ characters) in **Supabase Dashboard → Edge Functions → Secrets**.
   - **Important**: Turn **OFF** "Verify JWT with legacy secret" in Edge Function details (caller JWT and role are verified directly inside the function).

3. **`punch`** (`supabase/functions/punch/index.ts`) — **Phase 5**
   - Verifies signed QR token (`QR_HMAC_SECRET`), checks GPS accuracy (<= 100 m) and Haversine radius, resolves deployment-first shifts (including overnight shifts started yesterday), blocks duplicate scans within 120s (with consecutive-shift exception), flags open punches past cutoff as `missing_punch_out`, calculates worked/regular/OT/late/early/half-day server-side, and logs every attempt to `punch_attempts`.
   - **Important**: Turn **OFF** "Verify JWT with legacy secret" in Edge Function details.

4. **`admin-attendance`** (`supabase/functions/admin-attendance/index.ts`) — **Phase 6**
   - Strictly Admin-only server function for manual attendance entries and corrections (single day or date range, e.g., Omnypark Office direct visits or lost/damaged phones).
   - Requires a non-empty reason, flags every row `is_manual = true`, recalculates worked/regular/OT/late/early/half-day server-side, and writes an immutable entry to `audit_log`.
   - **Important**: Turn **OFF** "Verify JWT with legacy secret" in Edge Function details.

## How to Deploy in the Supabase Dashboard

1. Open your Supabase project -> **Edge Functions**.
2. Click **Deploy a new function** -> **Via Editor**.
3. Paste the entire contents of `supabase/functions/<name>/index.ts` into the editor.
4. Set the **Function name** exactly (for example: `manage-users` or `issue-qr-token`).
5. Click **Deploy function**.
6. Open the function's **Details / Settings** and turn **OFF "Verify JWT with legacy secret"**.
