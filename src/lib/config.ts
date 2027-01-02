import type { UserRole } from '../types/attendance';

export const APP_NAME = 'Omnypark Attendance';
export const COMPANY_NAME = 'Omnypark Management Services LLC';
export const COMPANY_LOGO_PATH = '/assets/aistudio/LOGO_cc7a7fae.png';
export const APP_TIMEZONE = 'Asia/Dubai';
export const INTERNAL_EMAIL_DOMAIN = 'omnypark.internal';
export const COPYRIGHT_YEAR = new Date().getFullYear();
export const LEGAL_COPYRIGHT_SHORT = `© ${COPYRIGHT_YEAR} ${COMPANY_NAME}. All rights reserved.`;
export const LEGAL_TRADEMARK_NOTICE = `Omnypark™ and the Omnypark logo are trademarks of ${COMPANY_NAME} (Dubai, United Arab Emirates). Authorized personnel only.`;

export const ROLE_LABELS: Record<UserRole, string> = {
  employee: 'Employee',
  hr: 'HR',
  admin: 'Admin',
  branch_screen: 'Branch Screen',
};

export const INITIAL_SITES = [
  'Souq Extra DIP',
  'Emaar Avigna',
  'First Avenue Mall',
  'Omnypark Office',
] as const;

export const DEFAULT_CALCULATION_RULES = {
  timezone: APP_TIMEZONE,
  lateGraceMinutes: 10,
  earlyDepartureGraceMinutes: 0,
  halfDayThresholdPercent: 50,
  souqOvertimeAfterHours: 10,
  souqOvertimeMaxHours: 2,
  capWorkedAtShiftEnd: true,
  duplicateScanSeconds: 120,
  missingPunchOutHoursAfterShiftEnd: 6,
  qrRefreshSeconds: 30,
  qrValiditySeconds: 45,
  maxGpsAccuracyMeters: 100,
  defaultSiteRadiusMeters: 100,
} as const;

export function usernameToInternalEmail(username: string): string {
  const clean = username.trim().toLowerCase().replace(/[^a-z0-9._-]/g, '');
  return `${clean}@${INTERNAL_EMAIL_DOMAIN}`;
}

export interface PhaseItem {
  number: number;
  title: string;
  summary: string;
  status: 'done' | 'current' | 'upcoming';
}

export const BUILD_PHASES: PhaseItem[] = [
  {
    number: 1,
    title: 'Project setup, folder structure, GitHub sync',
    summary: 'Front-end skeleton, packages, Cloudflare SPA config, and setup documentation.',
    status: 'done',
  },
  {
    number: 2,
    title: 'Database tables, security rules, seed data',
    summary: 'Numbered SQL files for Supabase, initial sites, 14 employees, schedules, and first Admin.',
    status: 'done',
  },
  {
    number: 3,
    title: 'Login, roles, and employee management',
    summary: 'Username sign-in, first-login password change, and Admin account management Edge Function.',
    status: 'done',
  },
  {
    number: 4,
    title: 'Branch QR screen and token function',
    summary: 'Full-screen rotating QR display refreshing every 30 seconds with HMAC verification.',
    status: 'done',
  },
  {
    number: 5,
    title: 'Phone scanning, GPS check, and punch function',
    summary: 'Camera QR scanner, location check within site radius, and server-side punch recording.',
    status: 'done',
  },
  {
    number: 6,
    title: 'Calculations, dashboard, corrections, audit log',
    summary: 'Live site view, employee details dashboard, leaves, holidays, deployments, and manual edits.',
    status: 'done',
  },
  {
    number: 7,
    title: 'Monthly reports and backup export',
    summary: 'Excel and PDF downloads by employee and site, plus Admin full JSON backup export.',
    status: 'done',
  },
  {
    number: 8,
    title: 'Install to phone, Cloudflare deploy, test checklist',
    summary: 'PWA manifest and service worker, live Cloudflare deployment, and full walkthrough.',
    status: 'done',
  },
];
