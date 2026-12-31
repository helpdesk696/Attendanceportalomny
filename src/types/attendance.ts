export type UserRole = 'employee' | 'hr' | 'admin' | 'branch_screen';

export interface Site {
  id: string;
  name: string;
  latitude: number | null;
  longitude: number | null;
  radiusMeters: number;
  overtimeEnabled: boolean;
  isActive: boolean;
}

export interface Profile {
  id: string;
  username: string;
  fullName: string;
  role: UserRole;
  employeeId: string | null;
  assignedSiteId: string | null;
  mustChangePassword: boolean;
  isActive: boolean;
}

export interface SiteRecord {
  id: string;
  slug: string;
  name: string;
  latitude: number | null;
  longitude: number | null;
  radiusMeters: number;
  overtimeEnabled: boolean;
  isManualAllowed: boolean;
  isActive: boolean;
}

export interface EmployeeRecord {
  id: string;
  username: string;
  fullName: string;
  primarySiteId: string;
  isReliever: boolean;
  isActive: boolean;
  userId: string | null;
  notes: string | null;
}

export interface ScheduleRecord {
  id: string;
  employeeId: string;
  weekday: number;
  siteId: string | null;
  shiftStart: string | null;
  shiftEnd: string | null;
  isOff: boolean;
}

export interface ScheduleEntry {
  id: string;
  employeeId: string;
  weekday: number; // 0 = Sunday ... 6 = Saturday
  siteId: string | null;
  shiftStart: string | null; // "HH:MM" in Asia/Dubai
  shiftEnd: string | null;   // "HH:MM" in Asia/Dubai
  isOff: boolean;
}

export interface Deployment {
  id: string;
  employeeId: string;
  siteId: string;
  fromDate: string; // "YYYY-MM-DD"
  toDate: string;   // "YYYY-MM-DD"
  shiftStart: string;
  shiftEnd: string;
  note: string | null;
}

export type AttendanceStatus =
  | 'present'
  | 'late'
  | 'half_day'
  | 'absent'
  | 'missing_punch_out'
  | 'leave'
  | 'holiday'
  | 'off'
  | 'not_yet_due';

export interface AttendanceRecord {
  id: string;
  employeeId: string;
  shiftDate: string; // "YYYY-MM-DD" (night shift belongs to start date)
  siteId: string;
  scheduledStart: string | null;
  scheduledEnd: string | null;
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
  status: AttendanceStatus;
}

export interface AppSettings {
  timezone: string;
  lateGraceMinutes: number;
  earlyDepartureGraceMinutes: number;
  halfDayThresholdPercent: number;
  souqOvertimeAfterHours: number;
  souqOvertimeMaxHours: number;
  capWorkedAtShiftEnd: boolean;
  duplicateScanSeconds: number;
  missingPunchOutHoursAfterShiftEnd: number;
  qrRefreshSeconds: number;
  qrValiditySeconds: number;
  maxGpsAccuracyMeters: number;
  defaultSiteRadiusMeters: number;
}
