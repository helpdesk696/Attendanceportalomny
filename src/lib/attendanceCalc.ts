import { APP_TIMEZONE } from './config';
import type {
  AttendanceStatus,
  EmployeeRecord,
  ScheduleRecord,
  SiteRecord,
} from '../types/attendance';

export interface DbAttendanceRow {
  id: string;
  employee_id: string;
  shift_date: string;
  site_id: string;
  schedule_source: 'schedule' | 'deployment' | 'manual';
  scheduled_start: string | null;
  scheduled_end: string | null;
  punch_in_at: string | null;
  punch_out_at: string | null;
  worked_minutes: number;
  regular_minutes: number;
  overtime_minutes: number;
  is_late: boolean;
  is_early_departure: boolean;
  is_half_day: boolean;
  is_missing_punch_out: boolean;
  is_manual: boolean;
  manual_reason: string | null;
  status: AttendanceStatus;
}

export interface DbDeploymentRow {
  id: string;
  employee_id: string;
  site_id: string;
  from_date: string;
  to_date: string;
  shift_start: string;
  shift_end: string;
  note: string | null;
  updated_at?: string;
}

export interface DbLeaveRow {
  id: string;
  employee_id: string;
  leave_type_id: string;
  from_date: string;
  to_date: string;
  note: string | null;
}

export interface DbHolidayRow {
  id: string;
  holiday_date: string;
  name: string;
  site_id: string | null;
}

export interface DbLeaveTypeRef {
  id: string;
  code: string;
  name: string;
}

export function addDays(dateKey: string, days: number): string {
  const d = new Date(`${dateKey}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function getWeekdayFromDateKey(dateKey: string): number {
  return new Date(`${dateKey}T12:00:00Z`).getUTCDay(); // 0 = Sun .. 6 = Sat
}

export function formatDubaiTime(iso: string | null): string {
  if (!iso) return '—';
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: APP_TIMEZONE,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(new Date(iso));
}

export function formatDubaiDateTime(iso: string | null): string {
  if (!iso) return '—';
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: APP_TIMEZONE,
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(new Date(iso));
}

export function formatMinutes(minutes: number): string {
  if (minutes <= 0) return '0h 0m';
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${h}h ${m}m`;
}

export function formatHoursDecimal(minutes: number): string {
  return (minutes / 60).toFixed(2);
}

export function getMonthDateKeys(monthKey: string, upToDateKey?: string): string[] {
  const [yStr, mStr] = monthKey.split('-');
  const year = Number(yStr);
  const month = Number(mStr);
  if (!year || !month) return [];
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const list: string[] = [];
  for (let d = 1; d <= lastDay; d++) {
    const key = `${year}-${String(month).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    if (upToDateKey && key > upToDateKey) break;
    list.push(key);
  }
  return list;
}

export const STATUS_LABELS: Record<AttendanceStatus, string> = {
  present: 'Present',
  late: 'Late',
  half_day: 'Half-day',
  absent: 'Absent',
  missing_punch_out: 'Missing out',
  leave: 'Leave',
  holiday: 'Holiday',
  off: 'Weekly off',
  not_yet_due: 'Scheduled',
};

export function statusColorClass(status: AttendanceStatus): string {
  switch (status) {
    case 'present':
      return 'text-emerald-700';
    case 'late':
    case 'half_day':
      return 'text-amber-700';
    case 'absent':
    case 'missing_punch_out':
      return 'text-red-700';
    case 'leave':
    case 'holiday':
      return 'text-zinc-700';
    case 'off':
    case 'not_yet_due':
    default:
      return 'text-zinc-400';
  }
}

export interface ComputedDayRow {
  dateKey: string;
  employee: EmployeeRecord;
  siteId: string | null;
  siteName: string;
  shiftLabel: string;
  source: 'schedule' | 'deployment' | 'manual' | 'none';
  status: AttendanceStatus;
  punchInAt: string | null;
  punchOutAt: string | null;
  workedMinutes: number;
  regularMinutes: number;
  overtimeMinutes: number;
  isLate: boolean;
  isEarlyDeparture: boolean;
  isHalfDay: boolean;
  isMissingPunchOut: boolean;
  isManual: boolean;
  manualReason: string | null;
  leaveTypeCode: string | null;
  leaveTypeName: string | null;
  note: string | null;
  attendanceId: string | null;
}

export function resolveEmployeeDay(params: {
  employee: EmployeeRecord;
  dateKey: string;
  todayKey: string;
  nowMs?: number;
  sites: Record<string, SiteRecord>;
  schedules: ScheduleRecord[];
  deployments: DbDeploymentRow[];
  leaves: DbLeaveRow[];
  leaveTypes?: DbLeaveTypeRef[];
  holidays: DbHolidayRow[];
  attendance: DbAttendanceRow[];
}): ComputedDayRow {
  const {
    employee,
    dateKey,
    todayKey,
    nowMs = Date.now(),
    sites,
    schedules,
    deployments,
    leaves,
    leaveTypes = [],
    holidays,
    attendance,
  } = params;

  const att = attendance.find(
    (a) => a.employee_id === employee.id && a.shift_date === dateKey
  );

  const dep = deployments.find(
    (d) =>
      d.employee_id === employee.id && d.from_date <= dateKey && d.to_date >= dateKey
  );

  const weekday = getWeekdayFromDateKey(dateKey);
  const sched = schedules.find(
    (s) => s.employeeId === employee.id && s.weekday === weekday
  );

  const effectiveSiteId =
    att?.site_id ??
    dep?.site_id ??
    (!sched?.isOff ? sched?.siteId : null) ??
    employee.primarySiteId;

  const effectiveSite = effectiveSiteId ? sites[effectiveSiteId] : null;
  const shiftLabel = dep
    ? `${dep.shift_start.slice(0, 5)}–${dep.shift_end.slice(0, 5)}`
    : sched && !sched.isOff && sched.shiftStart && sched.shiftEnd
      ? `${sched.shiftStart.slice(0, 5)}–${sched.shiftEnd.slice(0, 5)}`
      : '—';

  if (att) {
    return {
      dateKey,
      employee,
      siteId: att.site_id,
      siteName: sites[att.site_id]?.name ?? 'Site',
      shiftLabel,
      source: att.is_manual ? 'manual' : att.schedule_source,
      status: att.status,
      punchInAt: att.punch_in_at,
      punchOutAt: att.punch_out_at,
      workedMinutes: att.worked_minutes,
      regularMinutes: att.regular_minutes,
      overtimeMinutes: att.overtime_minutes,
      isLate: att.is_late,
      isEarlyDeparture: att.is_early_departure,
      isHalfDay: att.is_half_day,
      isMissingPunchOut: att.is_missing_punch_out,
      isManual: att.is_manual,
      manualReason: att.manual_reason,
      leaveTypeCode: null,
      leaveTypeName: null,
      note: att.manual_reason ?? (att.schedule_source === 'deployment' ? dep?.note ?? null : null),
      attendanceId: att.id,
    };
  }

  // Holiday check (applies to all sites if site_id is null, or matching effective site)
  const holiday = holidays.find(
    (h) =>
      h.holiday_date === dateKey &&
      (h.site_id === null || h.site_id === effectiveSiteId)
  );
  if (holiday) {
    return {
      dateKey,
      employee,
      siteId: effectiveSiteId,
      siteName: effectiveSite?.name ?? '—',
      shiftLabel,
      source: dep ? 'deployment' : 'schedule',
      status: 'holiday',
      punchInAt: null,
      punchOutAt: null,
      workedMinutes: 0,
      regularMinutes: 0,
      overtimeMinutes: 0,
      isLate: false,
      isEarlyDeparture: false,
      isHalfDay: false,
      isMissingPunchOut: false,
      isManual: false,
      manualReason: null,
      leaveTypeCode: null,
      leaveTypeName: null,
      note: holiday.name,
      attendanceId: null,
    };
  }

  // Leave check
  const leave = leaves.find(
    (l) =>
      l.employee_id === employee.id && l.from_date <= dateKey && l.to_date >= dateKey
  );
  if (leave) {
    const leaveType = leaveTypes.find((lt) => lt.id === leave.leave_type_id);
    return {
      dateKey,
      employee,
      siteId: effectiveSiteId,
      siteName: effectiveSite?.name ?? '—',
      shiftLabel,
      source: dep ? 'deployment' : 'schedule',
      status: 'leave',
      punchInAt: null,
      punchOutAt: null,
      workedMinutes: 0,
      regularMinutes: 0,
      overtimeMinutes: 0,
      isLate: false,
      isEarlyDeparture: false,
      isHalfDay: false,
      isMissingPunchOut: false,
      isManual: false,
      manualReason: null,
      leaveTypeCode: leaveType?.code ?? null,
      leaveTypeName: leaveType?.name ?? 'Leave',
      note: leave.note ?? leaveType?.name ?? 'Approved leave',
      attendanceId: null,
    };
  }

  // Weekly off (unless deployed!)
  if (!dep && (!sched || sched.isOff)) {
    return {
      dateKey,
      employee,
      siteId: null,
      siteName: 'Weekly off',
      shiftLabel: '—',
      source: 'none',
      status: 'off',
      punchInAt: null,
      punchOutAt: null,
      workedMinutes: 0,
      regularMinutes: 0,
      overtimeMinutes: 0,
      isLate: false,
      isEarlyDeparture: false,
      isHalfDay: false,
      isMissingPunchOut: false,
      isManual: false,
      manualReason: null,
      leaveTypeCode: null,
      leaveTypeName: null,
      note: null,
      attendanceId: null,
    };
  }

  // Scheduled/Deployed shift with no punch yet: past date = absent, today = check start time
  let status: AttendanceStatus = 'absent';
  if (dateKey > todayKey) {
    status = 'not_yet_due';
  } else if (dateKey === todayKey) {
    const startHHMM = dep?.shift_start?.slice(0, 5) ?? sched?.shiftStart?.slice(0, 5);
    if (startHHMM) {
      const startMs = Date.parse(`${dateKey}T${startHHMM}:00+04:00`);
      // Mark absent only after shift end or past start + 2h? Keep clean: "Scheduled" until shift end!
      const endHHMM = dep?.shift_end?.slice(0, 5) ?? sched?.shiftEnd?.slice(0, 5);
      const endDateKey = endHHMM && endHHMM <= startHHMM ? addDays(dateKey, 1) : dateKey;
      const endMs = endHHMM
        ? Date.parse(`${endDateKey}T${endHHMM}:00+04:00`)
        : startMs + 8 * 3600 * 1000;
      status = nowMs < endMs ? 'not_yet_due' : 'absent';
    } else {
      status = 'not_yet_due';
    }
  }

  return {
    dateKey,
    employee,
    siteId: effectiveSiteId,
    siteName: effectiveSite?.name ?? '—',
    shiftLabel,
    source: dep ? 'deployment' : 'schedule',
    status,
    punchInAt: null,
    punchOutAt: null,
    workedMinutes: 0,
    regularMinutes: 0,
    overtimeMinutes: 0,
    isLate: false,
    isEarlyDeparture: false,
    isHalfDay: false,
    isMissingPunchOut: false,
    isManual: false,
    manualReason: null,
    leaveTypeCode: null,
    leaveTypeName: null,
    note: dep ? dep.note ?? 'Advance deployment' : null,
    attendanceId: null,
  };
}
