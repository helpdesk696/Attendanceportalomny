# Supabase SQL Files (Phase 2)

Run these files **in exact numbered order** inside:
**Supabase Dashboard -> SQL Editor -> New query -> Paste -> Run**

1. `001_schema.sql` — Creates all tables, enums, constraints, indexes, and the immutable audit log trigger.
2. `002_rls_policies.sql` — Enables Row Level Security on every table (browser can never write attendance or audit logs directly).
3. `003_seed_data.sql` — Seeds settings, leave types, 4 sites, 14 employees, and all 98 weekly shift rows.
4. `004_create_first_admin.sql` — Links your first Admin login (created manually in **Authentication -> Users**) to the `admin` role in `public.profiles`.

Always keep `PROGRESS.md` updated with which files you have already applied.
