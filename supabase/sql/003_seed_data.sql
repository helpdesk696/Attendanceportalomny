-- ============================================================================
-- Omnypark Attendance - 003_seed_data.sql
-- Run THIRD in Supabase Dashboard -> SQL Editor -> New query -> Run
-- Safe to re-run (uses ON CONFLICT updates/do nothing).
-- Seeds: settings, leave types, 4 sites, 14 employees, and all 98 shift rows.
-- Public holidays are NOT seeded (Admin adds them manually).
-- Site GPS coordinates are left NULL so Admin enters real locations later.
-- ============================================================================

-- 1. Settings (single configuration row)
insert into public.settings (
  id,
  timezone,
  late_grace_minutes,
  early_departure_grace_minutes,
  half_day_threshold_percent,
  souq_overtime_after_hours,
  souq_overtime_max_hours,
  cap_worked_at_shift_end,
  duplicate_scan_seconds,
  consecutive_shift_window_hours,
  missing_punch_out_hours_after_shift_end,
  open_punch_fallback_max_hours,
  qr_refresh_seconds,
  qr_validity_seconds,
  max_gps_accuracy_meters,
  default_site_radius_meters
) values (
  1, 'Asia/Dubai', 10, 0, 50, 10.00, 2.00, true,
  120, 2.00, 6.00, 16.00, 30, 45, 100, 100
)
on conflict (id) do nothing;

-- 2. Default Leave Types (Admin can edit or add more)
insert into public.leave_types (code, name, is_paid) values
  ('annual', 'Annual Leave', true),
  ('sick', 'Sick Leave', true),
  ('emergency', 'Emergency Leave', true),
  ('unpaid', 'Unpaid Leave', false)
on conflict (code) do nothing;

-- 3. Sites (4 initial sites; GPS lat/lng added later by Admin)
insert into public.sites (slug, name, radius_meters, overtime_enabled, is_manual_allowed) values
  ('souq-extra-dip', 'Souq Extra DIP', 100, true, false),
  ('emaar-avigna', 'Emaar Avigna', 100, false, false),
  ('first-avenue-mall', 'First Avenue Mall', 100, false, false),
  ('omnypark-office', 'Omnypark Office', 100, false, true)
on conflict (slug) do update set
  name = excluded.name,
  overtime_enabled = excluded.overtime_enabled,
  is_manual_allowed = excluded.is_manual_allowed;

-- 4. Employees (14 named employees)
insert into public.employees (username, full_name, primary_site_id, is_reliever)
select v.username, v.full_name, s.id, v.is_reliever
from (values
  ('stewart.robles', 'Stewart Jan Claud Robles', 'souq-extra-dip', false),
  ('yeboah.enock', 'Yeboah Enock', 'souq-extra-dip', false),
  ('abdul.basit', 'Abdul Basit', 'emaar-avigna', false),
  ('ahammed.emad', 'Ahammed Emad Emad E', 'emaar-avigna', false),
  ('zubair', 'Zubair', 'emaar-avigna', false),
  ('niru.niraula', 'Niru Niraula', 'first-avenue-mall', false),
  ('jocel.flores', 'Jocel A. Flores', 'first-avenue-mall', false),
  ('mayjay.arcao', 'May Jay Cloma Arcao', 'first-avenue-mall', false),
  ('ella.benida', 'Manuela Reambonanza Benida (Ella)', 'first-avenue-mall', false),
  ('gabanya.timothy', 'Gabanya Timothy', 'first-avenue-mall', false),
  ('james.mufumbiro', 'James Mufumbiro', 'first-avenue-mall', false),
  ('harish.r', 'Harish Ramachandran', 'omnypark-office', false),
  ('nizamuddin', 'Nizamuddin', 'omnypark-office', false),
  ('withanage', 'Withanage Gayindu Nethmika Withanage', 'emaar-avigna', true)
) as v(username, full_name, site_slug, is_reliever)
join public.sites s on s.slug = v.site_slug
on conflict (username) do update set
  full_name = excluded.full_name,
  primary_site_id = excluded.primary_site_id,
  is_reliever = excluded.is_reliever;

-- 5. Weekly Schedules for the 13 regular employees
-- Weekday numbers: 0 = Sun, 1 = Mon, 2 = Tue, 3 = Wed, 4 = Thu, 5 = Fri, 6 = Sat
with regular_rules(username, site_slug, shift_start, shift_end, off_days) as (
  values
    ('stewart.robles',  'souq-extra-dip',    time '07:00', time '19:00', array[6]::int[]),
    ('yeboah.enock',    'souq-extra-dip',    time '19:00', time '07:00', array[5]::int[]),
    ('abdul.basit',     'emaar-avigna',      time '08:00', time '17:00', array[0]::int[]),
    ('ahammed.emad',    'emaar-avigna',      time '10:00', time '20:00', array[6]::int[]),
    ('zubair',          'emaar-avigna',      time '08:00', time '17:00', array[0]::int[]),
    ('niru.niraula',    'first-avenue-mall', time '07:00', time '17:00', array[6]::int[]),
    ('jocel.flores',    'first-avenue-mall', time '07:00', time '17:00', array[6]::int[]),
    ('mayjay.arcao',    'first-avenue-mall', time '16:00', time '02:00', array[6]::int[]),
    ('ella.benida',     'first-avenue-mall', time '16:00', time '02:00', array[6]::int[]),
    ('gabanya.timothy', 'first-avenue-mall', time '10:00', time '20:00', array[6]::int[]),
    ('james.mufumbiro', 'first-avenue-mall', time '20:00', time '07:00', array[6]::int[]),
    ('harish.r',        'omnypark-office',   time '07:30', time '16:30', array[6,0]::int[]),
    ('nizamuddin',      'omnypark-office',   time '07:30', time '16:30', array[0]::int[])
),
expanded as (
  select
    e.id as employee_id,
    d.weekday::smallint as weekday,
    case when d.weekday = any(r.off_days) then null else s.id end as site_id,
    case when d.weekday = any(r.off_days) then null else r.shift_start end as shift_start,
    case when d.weekday = any(r.off_days) then null else r.shift_end end as shift_end,
    (d.weekday = any(r.off_days)) as is_off
  from regular_rules r
  join public.employees e on e.username = r.username
  join public.sites s on s.slug = r.site_slug
  cross join generate_series(0, 6) as d(weekday)
)
insert into public.schedules (employee_id, weekday, site_id, shift_start, shift_end, is_off)
select employee_id, weekday, site_id, shift_start, shift_end, is_off from expanded
on conflict (employee_id, weekday) do update set
  site_id = excluded.site_id,
  shift_start = excluded.shift_start,
  shift_end = excluded.shift_end,
  is_off = excluded.is_off;

-- 6. Split Schedule for Withanage Gayindu Nethmika Withanage (reliever)
-- Mon-Thu (1..4): Emaar Avigna 12:00-22:00
-- Fri (5):        Souq Extra DIP 19:00-07:00
-- Sat (6):        Souq Extra DIP 07:00-19:00
-- Sun (0):        Off
with reliever_days(weekday, site_slug, shift_start, shift_end, is_off) as (
  values
    (0::smallint, null,             null::time,   null::time,   true),
    (1::smallint, 'emaar-avigna',   time '12:00', time '22:00', false),
    (2::smallint, 'emaar-avigna',   time '12:00', time '22:00', false),
    (3::smallint, 'emaar-avigna',   time '12:00', time '22:00', false),
    (4::smallint, 'emaar-avigna',   time '12:00', time '22:00', false),
    (5::smallint, 'souq-extra-dip', time '19:00', time '07:00', false),
    (6::smallint, 'souq-extra-dip', time '07:00', time '19:00', false)
)
insert into public.schedules (employee_id, weekday, site_id, shift_start, shift_end, is_off)
select
  e.id,
  r.weekday,
  case when r.is_off then null else s.id end,
  r.shift_start,
  r.shift_end,
  r.is_off
from reliever_days r
join public.employees e on e.username = 'withanage'
left join public.sites s on s.slug = r.site_slug
on conflict (employee_id, weekday) do update set
  site_id = excluded.site_id,
  shift_start = excluded.shift_start,
  shift_end = excluded.shift_end,
  is_off = excluded.is_off;
