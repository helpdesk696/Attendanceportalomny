import { useState } from 'react';
import {
  CalendarCheck2,
  FileSpreadsheet,
  MonitorSmartphone,
  QrCode,
  ShieldCheck,
  Users,
} from 'lucide-react';
import type { UserRole } from '../types/attendance';
import { ROLE_LABELS } from '../lib/config';

interface RoleDetails {
  role: UserRole;
  device: string;
  summary: string;
  capabilities: string[];
  restrictions: string;
}

const ROLE_DETAILS: RoleDetails[] = [
  {
    role: 'employee',
    device: 'Phone first',
    summary: 'Fast daily punch-in and punch-out with live status and personal attendance history.',
    capabilities: [
      'Sign in with username and change temporary password at first login',
      'Tap Scan QR to send the branch token and GPS location for server check',
      'View today’s shift site, punch times, and clear success or rejection reasons',
      'Review personal past attendance, worked hours, and late or overtime marks',
    ],
    restrictions: 'Cannot view other staff records or edit any attendance entry.',
  },
  {
    role: 'hr',
    device: 'Desktop',
    summary: 'Read-only visibility across all sites, reporting tools, and an individual employee dashboard.',
    capabilities: [
      'Live daily board grouped by site (present, late, absent, not yet due)',
      'Dedicated Employee Details Dashboard with monthly totals, shifts, and leaves',
      'Filtered attendance log and read-only audit history',
      'Monthly Excel and PDF report downloads by employee and by site',
    ],
    restrictions: 'Cannot add, edit, or override attendance, schedules, or accounts.',
  },
  {
    role: 'admin',
    device: 'Desktop',
    summary: 'Full operational control over staff accounts, sites, shifts, exceptions, and backups.',
    capabilities: [
      'Create accounts, reset passwords, and activate or deactivate users',
      'Manage sites, GPS coordinates, radius, and calculation rules',
      'Edit weekly schedules, temporary deployments, leaves, and public holidays',
      'Apply reasoned manual corrections (logged automatically) and export full JSON backups',
    ],
    restrictions: 'Audit log entries are append-only; even Admin cannot edit or delete the log.',
  },
  {
    role: 'branch_screen',
    device: 'Branch Windows PC',
    summary: 'Full-screen kiosk display dedicated to a single site’s rotating attendance QR code.',
    capabilities: [
      'Shows only its assigned site name, live Asia/Dubai clock, and current QR code',
      'Requests a newly signed HMAC token every 30 seconds (valid for 45 seconds)',
      'Uses the browser Wake Lock API where supported to keep the screen awake',
    ],
    restrictions: 'No access to attendance records, reports, employee lists, or other sites.',
  },
];

function roleIcon(role: UserRole) {
  switch (role) {
    case 'employee':
      return <MonitorSmartphone className="h-4 w-4 shrink-0" aria-hidden="true" />;
    case 'hr':
      return <FileSpreadsheet className="h-4 w-4 shrink-0" aria-hidden="true" />;
    case 'admin':
      return <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />;
    case 'branch_screen':
      return <QrCode className="h-4 w-4 shrink-0" aria-hidden="true" />;
  }
}

export function RolePreview() {
  const [selectedRole, setSelectedRole] = useState<UserRole>('employee');
  const current = ROLE_DETAILS.find((item) => item.role === selectedRole) ?? ROLE_DETAILS[0];

  return (
    <section id="roles" className="py-12 border-t border-zinc-200">
      <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
        <div className="max-w-2xl">
          <h2 className="text-xl font-bold tracking-tight text-zinc-950">
            Role workspaces
          </h2>
          <p className="mt-2 text-sm leading-6 text-zinc-600">
            One web app serves four distinct roles. Permissions are enforced inside PostgreSQL
            Row Level Security and Supabase Edge Functions so browser access stays strictly scoped.
          </p>
        </div>

        <div
          className="inline-flex flex-wrap gap-1 rounded-lg bg-zinc-100 p-1"
          role="tablist"
          aria-label="Application roles"
        >
          {ROLE_DETAILS.map((item) => {
            const active = item.role === selectedRole;
            return (
              <button
                key={item.role}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSelectedRole(item.role)}
                className={`min-h-[38px] inline-flex items-center gap-2 rounded-md px-3.5 py-2 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  active
                    ? 'bg-white text-zinc-950 shadow-sm'
                    : 'text-zinc-600 hover:text-zinc-950'
                }`}
              >
                {roleIcon(item.role)}
                <span>{ROLE_LABELS[item.role]}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="mt-8 grid gap-8 lg:grid-cols-12 items-start">
        <div className="lg:col-span-5">
          <div className="text-xs font-semibold text-emerald-700">
            {ROLE_LABELS[current.role]} · {current.device}
          </div>
          <h3 className="mt-2 text-lg font-bold text-zinc-950">
            {current.summary}
          </h3>
          <p className="mt-4 pt-4 border-t border-zinc-200 text-sm text-zinc-600">
            <span className="font-semibold text-zinc-900">Access boundary: </span>
            {current.restrictions}
          </p>
        </div>

        <div className="lg:col-span-7 divide-y divide-zinc-200 border-y border-zinc-200">
          {current.capabilities.map((capability, index) => (
            <div key={capability} className="flex items-start gap-4 py-4">
              <span className="font-mono text-xs text-zinc-400 tabular-nums pt-0.5">
                0{index + 1}
              </span>
              <p className="text-sm leading-6 text-zinc-700">{capability}</p>
            </div>
          ))}
        </div>
      </div>

      <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-4 pt-8 border-t border-zinc-200">
        <div>
          <div className="flex items-center gap-2 text-xs text-zinc-500">
            <Users className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Initial staff seeded</span>
          </div>
          <p className="mt-1.5 font-mono text-2xl font-bold text-zinc-950 tabular-nums">
            14
          </p>
          <p className="mt-1 text-xs text-zinc-500">Up to 20+ supported in Admin</p>
        </div>
        <div>
          <div className="flex items-center gap-2 text-xs text-zinc-500">
            <CalendarCheck2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Initial sites seeded</span>
          </div>
          <p className="mt-1.5 font-mono text-2xl font-bold text-zinc-950 tabular-nums">
            4
          </p>
          <p className="mt-1 text-xs text-zinc-500">Souq Extra DIP, Emaar, First Ave, Office</p>
        </div>
        <div>
          <div className="text-xs text-zinc-500">QR refresh / validity</div>
          <p className="mt-1.5 font-mono text-2xl font-bold text-zinc-950 tabular-nums">
            30s / 45s
          </p>
          <p className="mt-1 text-xs text-zinc-500">HMAC-signed server tokens</p>
        </div>
        <div>
          <div className="text-xs text-zinc-500">Default GPS radius / limit</div>
          <p className="mt-1.5 font-mono text-2xl font-bold text-zinc-950 tabular-nums">
            100 m
          </p>
          <p className="mt-1 text-xs text-zinc-500">Accuracy worse than 100 m rejected</p>
        </div>
      </div>
    </section>
  );
}
