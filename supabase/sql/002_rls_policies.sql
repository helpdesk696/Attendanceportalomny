-- ============================================================================
-- Omnypark Attendance - 002_rls_policies.sql
-- Run SECOND in Supabase Dashboard -> SQL Editor -> New query -> Run
-- Enables Row Level Security on every table with strict least-privilege rules.
-- Browser clients can NEVER insert, update, or delete attendance or audit_log.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- SECURITY DEFINER helpers (safe search_path prevents RLS recursion)
-- ----------------------------------------------------------------------------
create or replace function public.current_user_role()
returns public.user_role
language sql
stable
security definer
set search_path = public
as $$
  select p.role
  from public.profiles p
  where p.id = auth.uid() and p.is_active = true
  limit 1;
$$;

create or replace function public.current_employee_id()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select p.employee_id
  from public.profiles p
  where p.id = auth.uid() and p.is_active = true
  limit 1;
$$;

create or replace function public.current_assigned_site_id()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select p.assigned_site_id
  from public.profiles p
  where p.id = auth.uid() and p.is_active = true
  limit 1;
$$;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(public.current_user_role() = 'admin', false);
$$;

create or replace function public.is_admin_or_hr()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(public.current_user_role() in ('admin', 'hr'), false);
$$;

-- Revoke execute from anonymous visitors where unnecessary
revoke all on function public.current_user_role() from anon;
revoke all on function public.current_employee_id() from anon;
revoke all on function public.current_assigned_site_id() from anon;
revoke all on function public.is_admin() from anon;
revoke all on function public.is_admin_or_hr() from anon;

-- ----------------------------------------------------------------------------
-- Enable RLS on EVERY table
-- ----------------------------------------------------------------------------
alter table public.sites enable row level security;
alter table public.employees enable row level security;
alter table public.profiles enable row level security;
alter table public.schedules enable row level security;
alter table public.deployments enable row level security;
alter table public.leave_types enable row level security;
alter table public.leaves enable row level security;
alter table public.holidays enable row level security;
alter table public.settings enable row level security;
alter table public.attendance enable row level security;
alter table public.punch_attempts enable row level security;
alter table public.audit_log enable row level security;

-- ----------------------------------------------------------------------------
-- sites
-- ----------------------------------------------------------------------------
drop policy if exists "sites_select_scoped" on public.sites;
create policy "sites_select_scoped" on public.sites
  for select to authenticated
  using (
    public.is_admin_or_hr()
    or (public.current_user_role() = 'branch_screen' and id = public.current_assigned_site_id())
    or (public.current_user_role() = 'employee')
  );

drop policy if exists "sites_admin_insert" on public.sites;
create policy "sites_admin_insert" on public.sites
  for insert to authenticated
  with check (public.is_admin());

drop policy if exists "sites_admin_update" on public.sites;
create policy "sites_admin_update" on public.sites
  for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "sites_admin_delete" on public.sites;
create policy "sites_admin_delete" on public.sites
  for delete to authenticated
  using (public.is_admin());

-- ----------------------------------------------------------------------------
-- employees
-- ----------------------------------------------------------------------------
drop policy if exists "employees_select_scoped" on public.employees;
create policy "employees_select_scoped" on public.employees
  for select to authenticated
  using (
    public.is_admin_or_hr()
    or id = public.current_employee_id()
  );

drop policy if exists "employees_admin_insert" on public.employees;
create policy "employees_admin_insert" on public.employees
  for insert to authenticated
  with check (public.is_admin());

drop policy if exists "employees_admin_update" on public.employees;
create policy "employees_admin_update" on public.employees
  for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- ----------------------------------------------------------------------------
-- profiles (users read self; Admin/HR read all; writes only via Admin or Edge Function)
-- ----------------------------------------------------------------------------
drop policy if exists "profiles_select_scoped" on public.profiles;
create policy "profiles_select_scoped" on public.profiles
  for select to authenticated
  using (
    id = auth.uid()
    or public.is_admin_or_hr()
  );

drop policy if exists "profiles_admin_update" on public.profiles;
create policy "profiles_admin_update" on public.profiles
  for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- ----------------------------------------------------------------------------
-- schedules
-- ----------------------------------------------------------------------------
drop policy if exists "schedules_select_scoped" on public.schedules;
create policy "schedules_select_scoped" on public.schedules
  for select to authenticated
  using (
    public.is_admin_or_hr()
    or employee_id = public.current_employee_id()
  );

drop policy if exists "schedules_admin_all_write" on public.schedules;
create policy "schedules_admin_all_write" on public.schedules
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- ----------------------------------------------------------------------------
-- deployments (advance site overrides)
-- ----------------------------------------------------------------------------
drop policy if exists "deployments_select_scoped" on public.deployments;
create policy "deployments_select_scoped" on public.deployments
  for select to authenticated
  using (
    public.is_admin_or_hr()
    or employee_id = public.current_employee_id()
  );

drop policy if exists "deployments_admin_write" on public.deployments;
create policy "deployments_admin_write" on public.deployments
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- ----------------------------------------------------------------------------
-- leave_types
-- ----------------------------------------------------------------------------
drop policy if exists "leave_types_select_authenticated" on public.leave_types;
create policy "leave_types_select_authenticated" on public.leave_types
  for select to authenticated
  using (public.is_admin_or_hr() or public.current_user_role() = 'employee');

drop policy if exists "leave_types_admin_write" on public.leave_types;
create policy "leave_types_admin_write" on public.leave_types
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- ----------------------------------------------------------------------------
-- leaves
-- ----------------------------------------------------------------------------
drop policy if exists "leaves_select_scoped" on public.leaves;
create policy "leaves_select_scoped" on public.leaves
  for select to authenticated
  using (
    public.is_admin_or_hr()
    or employee_id = public.current_employee_id()
  );

drop policy if exists "leaves_admin_write" on public.leaves;
create policy "leaves_admin_write" on public.leaves
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- ----------------------------------------------------------------------------
-- holidays
-- ----------------------------------------------------------------------------
drop policy if exists "holidays_select_authenticated" on public.holidays;
create policy "holidays_select_authenticated" on public.holidays
  for select to authenticated
  using (public.is_admin_or_hr() or public.current_user_role() = 'employee');

drop policy if exists "holidays_admin_write" on public.holidays;
create policy "holidays_admin_write" on public.holidays
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- ----------------------------------------------------------------------------
-- settings
-- ----------------------------------------------------------------------------
drop policy if exists "settings_select_authenticated" on public.settings;
create policy "settings_select_authenticated" on public.settings
  for select to authenticated
  using (
    public.is_admin_or_hr()
    or public.current_user_role() in ('employee', 'branch_screen')
  );

drop policy if exists "settings_admin_update" on public.settings;
create policy "settings_admin_update" on public.settings
  for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- ----------------------------------------------------------------------------
-- attendance (READ ONLY from browser! All inserts/updates run in Edge Functions)
-- ----------------------------------------------------------------------------
drop policy if exists "attendance_select_scoped" on public.attendance;
create policy "attendance_select_scoped" on public.attendance
  for select to authenticated
  using (
    public.is_admin_or_hr()
    or employee_id = public.current_employee_id()
  );

-- Explicitly NO insert, update, or delete policies on public.attendance.
-- Even Admin browser calls must go through the server-side Edge Function so
-- every manual correction is validated, marked Manual, and logged atomically.

-- ----------------------------------------------------------------------------
-- punch_attempts (Admin/HR read only; Edge Functions insert with secret key)
-- ----------------------------------------------------------------------------
drop policy if exists "punch_attempts_select_admin_hr" on public.punch_attempts;
create policy "punch_attempts_select_admin_hr" on public.punch_attempts
  for select to authenticated
  using (public.is_admin_or_hr());

-- ----------------------------------------------------------------------------
-- audit_log (Admin/HR read only; NO browser insert, update, or delete)
-- ----------------------------------------------------------------------------
drop policy if exists "audit_log_select_admin_hr" on public.audit_log;
create policy "audit_log_select_admin_hr" on public.audit_log
  for select to authenticated
  using (public.is_admin_or_hr());
