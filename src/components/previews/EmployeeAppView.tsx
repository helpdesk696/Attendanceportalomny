import { useState } from 'react';
import {
  Clock,
  History,
  MapPin,
  QrCode,
  User,
  CheckCircle2,
  CalendarDays,
} from 'lucide-react';
import { SEED_EMPLOYEES, getInitials, getSiteById, getSiteName } from '../../data/seedCatalog';
import { APP_TIMEZONE, COMPANY_LOGO_PATH } from '../../lib/config';
import { useDubaiClock } from '../../hooks/useDubaiClock';

type MobileTab = 'today' | 'history' | 'profile';

export function EmployeeAppView() {
  const { time, date } = useDubaiClock();
  const [selectedId, setSelectedId] = useState(SEED_EMPLOYEES[0].id);
  const [activeTab, setActiveTab] = useState<MobileTab>('today');
  const [scanHint, setScanHint] = useState(false);

  const employee = SEED_EMPLOYEES.find((e) => e.id === selectedId) ?? SEED_EMPLOYEES[0];
  const site = getSiteById(employee.primarySiteId);

  return (
    <div className="mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-8 py-8">
      <div className="grid gap-10 lg:grid-cols-12 items-start">
        <div className="lg:col-span-5 flex flex-col justify-between">
          <div>
            <p className="text-xs font-semibold text-emerald-700">Employee phone app</p>
            <h1 className="mt-2 text-3xl font-bold tracking-tight text-zinc-950 leading-tight">
              Simple, clean, and built for one-thumb use.
            </h1>
            <p className="mt-3 text-sm leading-6 text-zinc-600">
              Employees tap <span className="font-semibold text-zinc-950">Scan QR</span> at
              their assigned site. The server verifies that the scanned QR belongs to their
              scheduled site today and checks phone GPS automatically.
            </p>
          </div>

          <div className="mt-8 rounded-xl border border-zinc-200 bg-white p-5">
            <label
              htmlFor="employee-preview-select"
              className="block text-xs font-semibold text-zinc-600"
            >
              Preview schedule for
            </label>
            <select
              id="employee-preview-select"
              value={selectedId}
              onChange={(e) => {
                setSelectedId(e.target.value);
                setScanHint(false);
              }}
              className="mt-2 block h-11 w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 text-sm font-medium text-zinc-900 focus:border-zinc-900 focus:outline-none"
            >
              {SEED_EMPLOYEES.map((emp) => (
                <option key={emp.id} value={emp.id}>
                  {emp.fullName} — {getSiteName(emp.primarySiteId)}
                </option>
              ))}
            </select>
            <p className="mt-3 text-xs leading-5 text-zinc-500">
              Showing real shift schedules from your table. Camera scanning connects in Phase 5.
            </p>
          </div>

          <div className="mt-6 space-y-3 text-sm text-zinc-700">
            <div className="flex items-start gap-2.5">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
              <span>Each site has its own unique QR token — scanning another site is rejected</span>
            </div>
            <div className="flex items-start gap-2.5">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
              <span>Rejects GPS accuracy worse than 100 m or outside site radius</span>
            </div>
            <div className="flex items-start gap-2.5">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
              <span>Admin can add manual entries for direct visits or lost/damaged phones</span>
            </div>
          </div>
        </div>

        <div className="lg:col-span-7 flex justify-center lg:justify-end">
          <div className="w-full max-w-[390px] overflow-hidden rounded-[2rem] border border-zinc-300 bg-[#f8f9fa] shadow-[0_20px_50px_rgba(17,24,39,0.08)] flex flex-col min-h-[690px]">
            <div className="flex items-center justify-between bg-white px-4 h-16 border-b border-zinc-200">
              <img
                src={COMPANY_LOGO_PATH}
                alt="Omnypark Management Services LLC"
                className="logo-crisp h-11 w-auto object-contain block"
              />
              <span className="font-mono text-xs font-semibold text-zinc-600 tabular-nums shrink-0">
                {time.slice(0, 5)}
              </span>
            </div>

            <div className="flex-1 p-5 flex flex-col">
              {activeTab === 'today' && (
                <div className="flex-1 flex flex-col justify-between gap-6">
                  <div>
                    <p className="text-xs text-zinc-500">{date}</p>
                    <h2 className="mt-1 text-2xl font-bold text-zinc-950">
                      Hello, {employee.fullName.split(' ')[0]}
                    </h2>

                    <div className="mt-5 rounded-2xl bg-zinc-950 p-5 text-white">
                      <div className="flex items-center justify-between gap-3">
                        <span className="text-xs font-medium text-zinc-400">
                          Today&apos;s shift
                        </span>
                        <span className="font-mono text-xs font-semibold text-emerald-400 tabular-nums">
                          {employee.shiftLabel}
                        </span>
                      </div>
                      <div className="mt-3 flex items-center gap-2 text-lg font-bold text-white">
                        <MapPin className="h-4 w-4 text-zinc-400 shrink-0" aria-hidden="true" />
                        <span className="truncate">{site.name}</span>
                      </div>
                      <p className="mt-1.5 text-xs text-zinc-400">
                        Weekly off: {employee.weeklyOff} · {APP_TIMEZONE}
                      </p>

                      <div className="mt-5 pt-4 border-t border-white/10 grid grid-cols-2 gap-4">
                        <div>
                          <p className="text-[11px] text-zinc-400">Punch in</p>
                          <p className="mt-1 font-mono text-xl font-bold text-white tabular-nums">
                            — —
                          </p>
                        </div>
                        <div>
                          <p className="text-[11px] text-zinc-400">Punch out</p>
                          <p className="mt-1 font-mono text-xl font-bold text-white tabular-nums">
                            — —
                          </p>
                        </div>
                      </div>
                    </div>

                    {scanHint && (
                      <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs leading-5 text-emerald-900">
                        Camera scanner and GPS radius check connect in Phase 5. Scanning
                        automatically validates the QR token for {site.name}.
                      </div>
                    )}
                  </div>

                  <div>
                    <button
                      type="button"
                      onClick={() => setScanHint(true)}
                      className="flex min-h-[54px] w-full items-center justify-center gap-2.5 rounded-xl bg-emerald-700 px-5 py-3.5 text-base font-semibold text-white hover:bg-emerald-800 active:scale-[0.99] transition-all cursor-pointer"
                    >
                      <QrCode className="h-5 w-5" aria-hidden="true" />
                      <span>Scan QR</span>
                    </button>
                    <p className="mt-2.5 text-center text-xs text-zinc-500">
                      GPS check runs automatically when scanning
                    </p>
                  </div>
                </div>
              )}

              {activeTab === 'history' && (
                <div className="flex-1 flex flex-col">
                  <h2 className="text-lg font-bold text-zinc-950">My history</h2>
                  <p className="mt-1 text-xs text-zinc-500">
                    Read-only record of your shifts and hours worked.
                  </p>
                  <div className="mt-6 flex-1 rounded-2xl border border-dashed border-zinc-300 bg-white p-6 flex flex-col items-center justify-center text-center">
                    <CalendarDays className="h-9 w-9 text-zinc-300" aria-hidden="true" />
                    <p className="mt-3 text-sm font-semibold text-zinc-800">
                      No punches yet
                    </p>
                    <p className="mt-1 text-xs leading-5 text-zinc-500 max-w-[240px]">
                      Once Supabase and the QR scanner are live, daily punch times, late marks,
                      manual entries, and overtime hours will appear here.
                    </p>
                  </div>
                </div>
              )}

              {activeTab === 'profile' && (
                <div className="flex-1 flex flex-col">
                  <div className="rounded-xl border border-zinc-200 bg-white p-4 flex items-center gap-3.5">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-zinc-900 text-xs font-bold text-white">
                      {getInitials(employee.fullName)}
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-zinc-950">
                        {employee.fullName}
                      </p>
                      <p className="truncate font-mono text-xs text-zinc-500">
                        {employee.username}
                      </p>
                    </div>
                  </div>

                  <div className="mt-4 rounded-xl border border-zinc-200 bg-white divide-y divide-zinc-100 overflow-hidden">
                    {employee.weeklyPattern.map((row) => (
                      <div
                        key={row.day}
                        className="flex items-center justify-between px-4 py-3 text-xs"
                      >
                        <span className="font-semibold text-zinc-900 w-10">{row.day}</span>
                        <span
                          className={
                            row.isOff
                              ? 'text-zinc-400'
                              : 'text-zinc-600 truncate px-2'
                          }
                        >
                          {row.isOff ? 'Weekly off' : row.site}
                        </span>
                        <span className="font-mono font-semibold text-zinc-900 tabular-nums shrink-0">
                          {row.isOff ? '—' : row.shift}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <nav
              className="grid grid-cols-3 border-t border-zinc-200 bg-white h-16"
              aria-label="Employee navigation"
            >
              {(
                [
                  { id: 'today', label: 'Today', icon: Clock },
                  { id: 'history', label: 'History', icon: History },
                  { id: 'profile', label: 'Schedule', icon: User },
                ] as const
              ).map((tab) => {
                const Icon = tab.icon;
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`flex flex-col items-center justify-center gap-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                      active ? 'text-zinc-950' : 'text-zinc-400 hover:text-zinc-800'
                    }`}
                  >
                    <Icon className="h-5 w-5" aria-hidden="true" />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </nav>
          </div>
        </div>
      </div>
    </div>
  );
}
