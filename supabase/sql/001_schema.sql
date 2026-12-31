-- ============================================================================
-- Omnypark Attendance - 001_schema.sql
-- Run FIRST in Supabase Dashboard -> SQL Editor -> New query -> Run
-- Safe to re-run (uses IF NOT EXISTS where supported).
-- Time zone for all business rules: Asia/Dubai (timestamps stored in UTC).
-- ============================================================================

create extension if not exists pgcrypto;

-- ----------------------------------------------------------------------------
-- Enums
-- ----------------------------------------------------------------------------
do $$ begin
  create type public.user_role as enum ('employee', 'hr', 'admin', 'branch_screen');
exception
  when duplicate_object then null;
end $$;

do $$ begin
  create type public.attendance_status as enum (
    'present',
    'late',
    'half_day',
    'absent',
    'missing_punch_out',
    'leave',
    'holiday',
    'off',
    'not_yet_due'
  );
exception
  when duplicate_object then null;
end $$;

do $$ begin
  create type public.schedule_source_type as enum ('schedule', 'deployment', 'manual');
exception
  when duplicate_object then null;
end $$;

-- ----------------------------------------------------------------------------
-- Helper trigger: auto-update updated_at
-- ----------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ----------------------------------------------------------------------------
-- 1. Sites
-- ----------------------------------------------------------------------------
create table if not exists public.sites (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null unique,
  latitude double precision,
  longitude double precision,
  radius_meters integer not null default 100 check (radius_meters > 0 and radius_meters <= 10000),
  overtime_enabled boolean not null default false,
  is_manual_allowed boolean not null default false,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_sites_updated_at on public.sites;
create trigger trg_sites_updated_at
  before update on public.sites
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 2. Employees (HR master roster, linked to auth.users when account is created)
-- ----------------------------------------------------------------------------
create table if not exists public.employees (
  id uuid primary key default gen_random_uuid(),
  username text not null unique check (username = lower(username) and username ~ '^[a-z0-9._-]+$'),
  full_name text not null,
  primary_site_id uuid not null references public.sites(id) on delete restrict,
  is_reliever boolean not null default false,
  is_active boolean not null default true,
  notes text,
  user_id uuid unique references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_employees_primary_site on public.employees(primary_site_id);

drop trigger if exists trg_employees_updated_at on public.employees;
create trigger trg_employees_updated_at
  before update on public.employees
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 3. Profiles (one row per Supabase Auth login)
-- ----------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text not null unique check (username = lower(username) and username ~ '^[a-z0-9._-]+$'),
  full_name text not null,
  role public.user_role not null,
  employee_id uuid unique references public.employees(id) on delete set null,
  assigned_site_id uuid references public.sites(id) on delete set null,
  must_change_password boolean not null default true,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint chk_branch_screen_requires_site
    check (role <> 'branch_screen' or assigned_site_id is not null)
);

drop trigger if exists trg_profiles_updated_at on public.profiles;
create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 4. Weekly Schedules (per employee, per weekday: 0 = Sunday .. 6 = Saturday)
-- ----------------------------------------------------------------------------
create table if not exists public.schedules (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null references public.employees(id) on delete cascade,
  weekday smallint not null check (weekday between 0 and 6),
  site_id uuid references public.sites(id) on delete restrict,
  shift_start time,
  shift_end time,
  is_off boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (employee_id, weekday),
  constraint chk_schedule_fields check (
    (is_off = true and site_id is null and shift_start is null and shift_end is null)
    or
    (is_off = false and site_id is not null and shift_start is not null and shift_end is not null)
  )
);

create index if not exists idx_schedules_employee on public.schedules(employee_id);
create index if not exists idx_schedules_site on public.schedules(site_id);

drop trigger if exists trg_schedules_updated_at on public.schedules;
create trigger trg_schedules_updated_at
  before update on public.schedules
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 5. Advance Deployments (override normal schedule for a date range)
-- ----------------------------------------------------------------------------
create table if not exists public.deployments (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null references public.employees(id) on delete cascade,
  site_id uuid not null references public.sites(id) on delete restrict,
  from_date date not null,
  to_date date not null,
  shift_start time not null,
  shift_end time not null,
  note text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (to_date >= from_date)
);

create index if not exists idx_deployments_employee_dates on public.deployments(employee_id, from_date, to_date);
create index if not exists idx_deployments_site_dates on public.deployments(site_id, from_date, to_date);

drop trigger if exists trg_deployments_updated_at on public.deployments;
create trigger trg_deployments_updated_at
  before update on public.deployments
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 6. Leave Types & Leaves
-- ----------------------------------------------------------------------------
create table if not exists public.leave_types (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null unique,
  is_paid boolean not null default true,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.leaves (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null references public.employees(id) on delete cascade,
  leave_type_id uuid not null references public.leave_types(id) on delete restrict,
  from_date date not null,
  to_date date not null,
  note text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (to_date >= from_date)
);

create index if not exists idx_leaves_employee_dates on public.leaves(employee_id, from_date, to_date);

drop trigger if exists trg_leaves_updated_at on public.leaves;
create trigger trg_leaves_updated_at
  before update on public.leaves
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 7. Public Holidays (added manually by Admin)
-- ----------------------------------------------------------------------------
create table if not exists public.holidays (
  id uuid primary key default gen_random_uuid(),
  holiday_date date not null,
  name text not null,
  site_id uuid references public.sites(id) on delete cascade,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create unique index if not exists idx_holidays_unique_all_sites
  on public.holidays(holiday_date) where site_id is null;
create unique index if not exists idx_holidays_unique_per_site
  on public.holidays(holiday_date, site_id) where site_id is not null;

-- ----------------------------------------------------------------------------
-- 8. Settings (single-row table for all calculation rules)
-- ----------------------------------------------------------------------------
create table if not exists public.settings (
  id integer primary key default 1 check (id = 1),
  timezone text not null default 'Asia/Dubai',
  late_grace_minutes integer not null default 10 check (late_grace_minutes >= 0),
  early_departure_grace_minutes integer not null default 0 check (early_departure_grace_minutes >= 0),
  half_day_threshold_percent integer not null default 50 check (half_day_threshold_percent between 1 and 100),
  souq_overtime_after_hours numeric(4,2) not null default 10.00 check (souq_overtime_after_hours > 0),
  souq_overtime_max_hours numeric(4,2) not null default 2.00 check (souq_overtime_max_hours >= 0),
  cap_worked_at_shift_end boolean not null default true,
  duplicate_scan_seconds integer not null default 120 check (duplicate_scan_seconds >= 0),
  consecutive_shift_window_hours numeric(4,2) not null default 2.00 check (consecutive_shift_window_hours >= 0),
  missing_punch_out_hours_after_shift_end numeric(4,2) not null default 6.00 check (missing_punch_out_hours_after_shift_end > 0),
  open_punch_fallback_max_hours numeric(4,2) not null default 16.00 check (open_punch_fallback_max_hours > 0),
  qr_refresh_seconds integer not null default 30 check (qr_refresh_seconds >= 10),
  qr_validity_seconds integer not null default 45 check (qr_validity_seconds >= 15),
  max_gps_accuracy_meters integer not null default 100 check (max_gps_accuracy_meters > 0),
  default_site_radius_meters integer not null default 100 check (default_site_radius_meters > 0),
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_settings_updated_at on public.settings;
create trigger trg_settings_updated_at
  before update on public.settings
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 9. Attendance (night shifts belong to start date; browser NEVER writes directly)
-- ----------------------------------------------------------------------------
create table if not exists public.attendance (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null references public.employees(id) on delete restrict,
  shift_date date not null,
  site_id uuid not null references public.sites(id) on delete restrict,
  schedule_source public.schedule_source_type not null default 'schedule',
  scheduled_start timestamptz,
  scheduled_end timestamptz,
  punch_in_at timestamptz,
  punch_out_at timestamptz,
  punch_in_lat double precision,
  punch_in_lng double precision,
  punch_in_accuracy_m double precision,
  punch_out_lat double precision,
  punch_out_lng double precision,
  punch_out_accuracy_m double precision,
  worked_minutes integer not null default 0 check (worked_minutes >= 0),
  regular_minutes integer not null default 0 check (regular_minutes >= 0),
  overtime_minutes integer not null default 0 check (overtime_minutes >= 0),
  is_late boolean not null default false,
  is_early_departure boolean not null default false,
  is_half_day boolean not null default false,
  is_missing_punch_out boolean not null default false,
  is_manual boolean not null default false,
  manual_reason text,
  status public.attendance_status not null default 'present',
  created_by uuid references auth.users(id) on delete set null,
  updated_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (employee_id, shift_date, site_id, scheduled_start)
);

create index if not exists idx_attendance_emp_date on public.attendance(employee_id, shift_date desc);
create index if not exists idx_attendance_date_site on public.attendance(shift_date desc, site_id);
create index if not exists idx_attendance_open_punches
  on public.attendance(employee_id, punch_in_at desc)
  where punch_in_at is not null and punch_out_at is null and is_missing_punch_out = false;

drop trigger if exists trg_attendance_updated_at on public.attendance;
create trigger trg_attendance_updated_at
  before update on public.attendance
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 10. Punch Attempts Log (helps Admin verify rejected scans; future-ready)
-- ----------------------------------------------------------------------------
create table if not exists public.punch_attempts (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid references public.employees(id) on delete set null,
  site_id uuid references public.sites(id) on delete set null,
  outcome text not null check (outcome in ('punch_in', 'punch_out', 'rejected', 'ignored_duplicate')),
  reason text,
  gps_accuracy_m double precision,
  distance_m double precision,
  created_at timestamptz not null default now()
);

create index if not exists idx_punch_attempts_created on public.punch_attempts(created_at desc);

-- ----------------------------------------------------------------------------
-- 11. Immutable Audit Log (NOBODY can update or delete rows)
-- ----------------------------------------------------------------------------
create table if not exists public.audit_log (
  id uuid primary key default gen_random_uuid(),
  actor_user_id uuid references auth.users(id) on delete set null,
  actor_username text not null,
  action text not null,
  entity_table text not null,
  entity_id text,
  old_value jsonb,
  new_value jsonb,
  reason text not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_audit_log_created on public.audit_log(created_at desc);
create index if not exists idx_audit_log_entity on public.audit_log(entity_table, entity_id);

create or replace function public.prevent_audit_log_mutation()
returns trigger
language plpgsql
as $$
begin
  raise exception 'audit_log is append-only and cannot be modified or deleted';
end;
$$;

drop trigger if exists trg_audit_log_no_update on public.audit_log;
create trigger trg_audit_log_no_update
  before update on public.audit_log
  for each row execute function public.prevent_audit_log_mutation();

drop trigger if exists trg_audit_log_no_delete on public.audit_log;
create trigger trg_audit_log_no_delete
  before delete on public.audit_log
  for each row execute function public.prevent_audit_log_mutation();
