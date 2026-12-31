import { useCallback, useEffect, useState } from 'react';
import {
  CalendarDays,
  CheckCircle2,
  Clock,
  History,
  LogOut,
  MapPin,
  QrCode,
  User,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useDubaiClock } from '../../hooks/useDubaiClock';
import { APP_TIMEZONE, COMPANY_LOGO_PATH } from '../../lib/config';
import { supabase } from '../../lib/supabase';
import { formatDubaiDateKey } from '../../lib/time';
import type { ScheduleRecord, SiteRecord } from '../../types/attendance';
import { PWAInstallButton } from '../common/PWAInstallButton';
import { QrScannerModal, type PunchSuccessResult } from './QrScannerModal';

const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

type MobileTab = 'today' | 'history' | 'schedule';

interface AttendanceRow {
  id: string;
  shift_date: string;
  site_id: string;
  schedule_source: string;
  punch_in_at: string | null;
  punch_out_at: string | null;
  worked_minutes: number;
  overtime_minutes: number;
  is_late: boolean;
  is_early_departure: boolean;
  is_half_day: boolean;
  is_missing_punch_out: boolean;
  is_manual: boolean;
  status: string;
}

function formatShift(start: string | null, end: string | null): string {
  if (!start || !end) return '—';
  return `${start.slice(0, 5)}–${end.slice(0, 5)}`;
}

function formatDubaiTime(iso: string | null): string {
  if (!iso) return '— —';
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: APP_TIMEZONE,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(new Date(iso));
}

function formatDuration(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${h}h ${m}m`;
}

function getDubaiWeekday(): number {
  const short = new Intl.DateTimeFormat('en-US', {
    timeZone: APP_TIMEZONE,
    weekday: 'short',
  }).format(new Date());
  const idx = DAY_NAMES.indexOf(short);
  return idx >= 0 ? idx : 0;
}

function formatStatusLabel(status: string): string {
  return status.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

export function LiveEmployeeWorkspace() {
  const { profile, signOut } = useAuth();
  const { time, date } = useDubaiClock();
  const [activeTab, setActiveTab] = useState<MobileTab>('today');
  const [schedules, setSchedules] = useState<ScheduleRecord[]>([]);
  const [sites, setSites] = useState<Record<string, SiteRecord>>({});
  const [history, setHistory] = useState<AttendanceRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [banner, setBanner] = useState<PunchSuccessResult | null>(null);

  const loadData = useCallback(async () => {
    if (!supabase || !profile?.employeeId) {
      setLoading(false);
      return;
    }

    const [schedRes, siteRes, attRes] = await Promise.all([
      supabase
        .from('schedules')
        .select('id, employee_id, weekday, site_id, shift_start, shift_end, is_off')
        .eq('employee_id', profile.employeeId)
        .order('weekday', { ascending: true }),
      supabase
        .from('sites')
        .select(
          'id, slug, name, latitude, longitude, radius_meters, overtime_enabled, is_manual_allowed, is_active'
        ),
      supabase
        .from('attendance')
        .select(
          'id, shift_date, site_id, schedule_source, punch_in_at, punch_out_at, worked_minutes, overtime_minutes, is_late, is_early_departure, is_half_day, is_missing_punch_out, is_manual, status'
        )
        .eq('employee_id', profile.employeeId)
        .order('shift_date', { ascending: false })
        .order('punch_in_at', { ascending: false })
        .limit(30),
    ]);

    if (siteRes.data) {
      const map: Record<string, SiteRecord> = {};
      for (const s of siteRes.data) {
        map[s.id] = {
          id: s.id,
          slug: s.slug,
          name: s.name,
          latitude: s.latitude,
          longitude: s.longitude,
          radiusMeters: s.radius_meters,
          overtimeEnabled: s.overtime_enabled,
          isManualAllowed: s.is_manual_allowed,
          isActive: s.is_active,
        };
      }
      setSites(map);
    }

    if (schedRes.data) {
      setSchedules(
        schedRes.data.map((r) => ({
          id: r.id,
          employeeId: r.employee_id,
          weekday: r.weekday,
          siteId: r.site_id,
          shiftStart: r.shift_start,
          shiftEnd: r.shift_end,
          isOff: r.is_off,
        }))
      );
    }

    if (attRes.data) {
      setHistory(attRes.data as AttendanceRow[]);
    }

    setLoading(false);
  }, [profile?.employeeId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const todayKey = formatDubaiDateKey();
  const todayWeekday = getDubaiWeekday();
  const todaySchedule = schedules.find((s) => s.weekday === todayWeekday) ?? null;
  const openPunch =
    history.find(
      (r) => r.punch_in_at && !r.punch_out_at && !r.is_missing_punch_out
    ) ?? null;
  const todayLatest =
    openPunch ?? history.find((r) => r.shift_date === todayKey) ?? null;
  const displaySiteId =
    todayLatest?.site_id ?? todaySchedule?.siteId ?? null;
  const displaySite = displaySiteId ? sites[displaySiteId] : null;
  const firstName = (profile?.fullName ?? 'Staff').split(' ')[0];

  const handlePunchSuccess = (result: PunchSuccessResult) => {
    setScannerOpen(false);
    setBanner(result);
    void loadData();
  };

  return (
    <div className="min-h-screen bg-[#f8f9fa] flex flex-col">
      <header className="sticky top-0 z-20 bg-white border-b border-zinc-200 px-4 h-16 flex items-center justify-between gap-3">
        <img
          src={COMPANY_LOGO_PATH}
          alt="Omnypark Management Services LLC"
          className="logo-crisp h-10 w-auto object-contain block"
        />
        <div className="flex items-center gap-2">
          <PWAInstallButton />
          <span className="font-mono text-xs font-semibold text-zinc-600 tabular-nums">
            {time.slice(0, 5)}
          </span>
          <button
            type="button"
            onClick={() => void signOut()}
            aria-label="Sign out"
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-zinc-200 text-zinc-600 hover:bg-zinc-50 hover:text-zinc-950 cursor-pointer"
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </header>

      <main className="flex-1 mx-auto w-full max-w-md px-4 py-6 pb-24 flex flex-col">
        {activeTab === 'today' && (
          <div className="flex-1 flex flex-col justify-between gap-6">
            <div>
              <p className="text-xs text-zinc-500">{date}</p>
              <h1 className="mt-1 text-2xl font-bold tracking-tight text-zinc-950">
                Hello, {firstName}
              </h1>

              {banner && (
                <div
                  role="status"
                  className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 flex items-start gap-2.5 text-xs leading-5 text-emerald-950"
                >
                  <CheckCircle2
                    className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5"
                    aria-hidden="true"
                  />
                  <span>{banner.message}</span>
                </div>
              )}

              <div className="mt-5 rounded-2xl bg-zinc-950 p-5 text-white">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-xs font-medium text-zinc-400">
                    {openPunch ? 'Currently punched in' : "Today's scheduled shift"}
                  </span>
                  <span className="font-mono text-xs font-semibold text-emerald-400 tabular-nums">
                    {loading
                      ? 'Loading…'
                      : todaySchedule?.isOff && !openPunch
                        ? 'Weekly off'
                        : todaySchedule
                          ? formatShift(todaySchedule.shiftStart, todaySchedule.shiftEnd)
                          : 'Assigned'}
                  </span>
                </div>

                <div className="mt-3 flex items-center gap-2 text-lg font-bold">
                  <MapPin className="h-4 w-4 text-zinc-400 shrink-0" aria-hidden="true" />
                  <span className="truncate">
                    {loading
                      ? 'Loading site…'
                      : displaySite?.name ??
                        (todaySchedule?.isOff ? 'Day off today' : 'Assigned site pending')}
                  </span>
                </div>
                <p className="mt-1.5 text-xs text-zinc-400">
                  {profile?.username} · {APP_TIMEZONE}
                </p>

                <div className="mt-5 pt-4 border-t border-white/10 grid grid-cols-2 gap-4">
                  <div>
                    <p className="text-[11px] text-zinc-400">Punch in</p>
                    <p className="mt-1 font-mono text-xl font-bold tabular-nums">
                      {formatDubaiTime(todayLatest?.punch_in_at ?? null)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-zinc-400">Punch out</p>
                    <p className="mt-1 font-mono text-xl font-bold tabular-nums">
                      {formatDubaiTime(todayLatest?.punch_out_at ?? null)}
                    </p>
                  </div>
                </div>
              </div>
            </div>

            <div>
              <button
                type="button"
                onClick={() => {
                  setBanner(null);
                  setScannerOpen(true);
                }}
                className="flex min-h-[56px] w-full items-center justify-center gap-2.5 rounded-xl bg-emerald-700 px-5 py-3.5 text-base font-semibold text-white hover:bg-emerald-800 active:scale-[0.99] transition-all cursor-pointer"
              >
                <QrCode className="h-5 w-5" aria-hidden="true" />
                <span>{openPunch ? 'Scan QR to punch out' : 'Scan QR to punch in'}</span>
              </button>
              <p className="mt-2.5 text-center text-xs text-zinc-500">
                Camera and GPS check run automatically
              </p>
            </div>
          </div>
        )}

        {activeTab === 'history' && (
          <div className="flex-1 flex flex-col">
            <h1 className="text-xl font-bold text-zinc-950">My history</h1>
            <p className="mt-1 text-xs text-zinc-500">
              Read-only record of your recent punches and hours worked.
            </p>

            {history.length === 0 ? (
              <div className="mt-6 flex-1 rounded-2xl border border-dashed border-zinc-300 bg-white p-8 flex flex-col items-center justify-center text-center">
                <CalendarDays className="h-9 w-9 text-zinc-300" aria-hidden="true" />
                <p className="mt-3 text-sm font-semibold text-zinc-800">
                  No punches recorded yet
                </p>
                <p className="mt-1 text-xs leading-5 text-zinc-500 max-w-xs">
                  Your daily punch-in, punch-out, late marks, and overtime will appear here
                  automatically.
                </p>
              </div>
            ) : (
              <div className="mt-5 space-y-3">
                {history.map((row) => (
                  <div
                    key={row.id}
                    className="rounded-xl border border-zinc-200 bg-white p-4 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <p className="font-mono text-xs font-bold text-zinc-950 tabular-nums">
                          {row.shift_date}
                        </p>
                        <p className="text-xs text-zinc-600">
                          {sites[row.site_id]?.name ?? 'Site'}
                          {row.is_manual ? ' · Manual' : ''}
                          {row.schedule_source === 'deployment' ? ' · Deployed' : ''}
                        </p>
                      </div>
                      <span
                        className={`text-xs font-semibold ${
                          row.status === 'present'
                            ? 'text-emerald-700'
                            : row.status === 'missing_punch_out' || row.status === 'absent'
                              ? 'text-red-700'
                              : 'text-amber-700'
                        }`}
                      >
                        {formatStatusLabel(row.status)}
                      </span>
                    </div>

                    <div className="pt-2 border-t border-zinc-100 flex items-center justify-between text-xs font-mono tabular-nums text-zinc-700">
                      <span>
                        In {formatDubaiTime(row.punch_in_at)} · Out{' '}
                        {formatDubaiTime(row.punch_out_at)}
                      </span>
                      <span className="font-semibold text-zinc-950">
                        {row.worked_minutes > 0 ? formatDuration(row.worked_minutes) : '—'}
                        {row.overtime_minutes > 0
                          ? ` (+${Math.round((row.overtime_minutes / 60) * 10) / 10}h OT)`
                          : ''}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {activeTab === 'schedule' && (
          <div className="space-y-4">
            <div className="rounded-xl border border-zinc-200 bg-white p-4">
              <p className="text-sm font-bold text-zinc-950">{profile?.fullName}</p>
              <p className="mt-0.5 font-mono text-xs text-zinc-500">{profile?.username}</p>
            </div>

            <div className="rounded-xl border border-zinc-200 bg-white divide-y divide-zinc-100 overflow-hidden">
              {DAY_NAMES.map((dayLabel, weekdayIdx) => {
                const row = schedules.find((s) => s.weekday === weekdayIdx);
                const rowSite = row?.siteId ? sites[row.siteId] : null;
                return (
                  <div
                    key={dayLabel}
                    className={`flex items-center justify-between px-4 py-3 text-xs ${
                      weekdayIdx === todayWeekday ? 'bg-zinc-50' : ''
                    }`}
                  >
                    <span className="font-semibold text-zinc-900 w-10">{dayLabel}</span>
                    <span className={row?.isOff || !row ? 'text-zinc-400' : 'text-zinc-700'}>
                      {loading
                        ? 'Loading…'
                        : row?.isOff
                          ? 'Weekly off'
                          : rowSite?.name ?? '—'}
                    </span>
                    <span className="font-mono font-semibold text-zinc-900 tabular-nums">
                      {loading
                        ? '—'
                        : row?.isOff || !row
                          ? '—'
                          : formatShift(row.shiftStart, row.shiftEnd)}
                    </span>
                  </div>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => void signOut()}
              className="flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-zinc-200 bg-white text-sm font-semibold text-zinc-700 hover:bg-zinc-50 cursor-pointer"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              <span>Sign out</span>
            </button>
          </div>
        )}
      </main>

      <nav
        className="fixed bottom-0 inset-x-0 z-20 bg-white border-t border-zinc-200 h-16"
        aria-label="Employee navigation"
      >
        <div className="mx-auto max-w-md grid grid-cols-3 h-full">
          {(
            [
              { id: 'today', label: 'Today', icon: Clock },
              { id: 'history', label: 'History', icon: History },
              { id: 'schedule', label: 'Schedule', icon: User },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`flex flex-col items-center justify-center gap-1 text-[11px] font-semibold cursor-pointer ${
                  active ? 'text-zinc-950' : 'text-zinc-400 hover:text-zinc-800'
                }`}
              >
                <Icon className="h-5 w-5" aria-hidden="true" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {scannerOpen && (
        <QrScannerModal
          onClose={() => setScannerOpen(false)}
          onSuccess={handlePunchSuccess}
        />
      )}
    </div>
  );
}
