-- ============================================================================
-- Omnypark Attendance - 004_create_first_admin.sql
-- Run FOURTH (ONLY AFTER creating your first Admin user in Supabase Auth UI).
--
-- Before running:
-- 1. Supabase Dashboard -> Authentication -> Users -> Add user -> Create new user
-- 2. Enter email: admin@omnypark.internal
-- 3. Enter a strong password YOU choose (never share or commit it)
-- 4. Turn ON "Auto Confirm User"
-- 5. Click "Create user", then run the SQL below.
-- ============================================================================

insert into public.profiles (id, username, full_name, role, must_change_password, is_active)
select
  u.id,
  'admin',
  'System Admin',
  'admin',
  false,
  true
from auth.users u
where lower(u.email) = 'admin@omnypark.internal'
on conflict (id) do update set
  role = 'admin',
  is_active = true,
  must_change_password = false;

-- Verify it worked (should return 1 row with username = 'admin' and role = 'admin'):
select id, username, full_name, role, is_active, created_at
from public.profiles
where username = 'admin';
