-- ============================================================================
-- Omnypark Attendance - 006_hr_readonly_lockdown.sql
-- Run in Supabase Dashboard -> SQL Editor -> New query -> Run
-- Tightens HR permissions to match the approved policy:
--   * HR CAN view: sites, employees, schedules, deployments, leaves, holidays,
--     and attendance (for Today/Past dates, Employee details, and Reports).
--   * HR CANNOT view: other users' profiles/logins, audit_log, or punch_attempts.
--   * Admin keeps full view + write control (attendance/audit_log via Edge Functions).
-- ============================================================================

-- 1. profiles: Users read only themselves; Admin reads all (HR cannot list logins)
drop policy if exists "profiles_select_scoped" on public.profiles;
create policy "profiles_select_scoped" on public.profiles
  for select to authenticated
  using (
    id = auth.uid()
    or public.is_admin()
  );

-- 2. punch_attempts: Admin only
drop policy if exists "punch_attempts_select_admin_hr" on public.punch_attempts;
drop policy if exists "punch_attempts_select_admin" on public.punch_attempts;
create policy "punch_attempts_select_admin" on public.punch_attempts
  for select to authenticated
  using (public.is_admin());

-- 3. audit_log: Admin only
drop policy if exists "audit_log_select_admin_hr" on public.audit_log;
drop policy if exists "audit_log_select_admin" on public.audit_log;
create policy "audit_log_select_admin" on public.audit_log
  for select to authenticated
  using (public.is_admin());
