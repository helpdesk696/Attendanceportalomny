-- ============================================================================
-- Omnypark Attendance - 005_grants.sql
-- Run ONCE in Supabase Dashboard -> SQL Editor -> New query -> Run
-- Fixes "permission denied for table profiles" on newer Supabase projects
-- while keeping strict least-privilege security (RLS still filters every row).
-- ============================================================================

-- 1. Lock down anonymous (logged-out) visitors completely
revoke all on all tables in schema public from anon;
revoke all on all sequences in schema public from anon;

-- 2. Allow signed-in users to reach the public schema and RLS helper functions
grant usage on schema public to authenticated;

grant execute on function public.current_user_role() to authenticated;
grant execute on function public.current_employee_id() to authenticated;
grant execute on function public.current_assigned_site_id() to authenticated;
grant execute on function public.is_admin() to authenticated;
grant execute on function public.is_admin_or_hr() to authenticated;

-- 3. SELECT grants (strictly filtered by RLS policies in 002_rls_policies.sql)
grant select on table
  public.sites,
  public.employees,
  public.profiles,
  public.schedules,
  public.deployments,
  public.leave_types,
  public.leaves,
  public.holidays,
  public.settings,
  public.attendance,
  public.punch_attempts,
  public.audit_log
to authenticated;

-- 4. Write grants ONLY on tables where RLS restricts writes to Admin
grant insert, update, delete on table public.sites to authenticated;
grant insert, update on table public.employees to authenticated;
grant update on table public.profiles to authenticated;
grant insert, update, delete on table public.schedules to authenticated;
grant insert, update, delete on table public.deployments to authenticated;
grant insert, update, delete on table public.leave_types to authenticated;
grant insert, update, delete on table public.leaves to authenticated;
grant insert, update, delete on table public.holidays to authenticated;
grant update on table public.settings to authenticated;

-- Explicitly NO insert/update/delete grants on:
--   public.attendance, public.punch_attempts, public.audit_log
-- (Those are written exclusively by server-side Edge Functions.)
revoke insert, update, delete, truncate on table
  public.attendance,
  public.punch_attempts,
  public.audit_log
from authenticated;

-- 5. Keep Edge Function server role (service_role / sb_secret) able to manage tables
grant usage on schema public to service_role;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
