import { useMemo, useState } from 'react';
import {
  Building2,
  Calendar,
  CalendarClock,
  CalendarOff,
  ChevronRight,
  ClipboardEdit,
  Download,
  FileSpreadsheet,
  LayoutDashboard,
  MapPin,
  Menu,
  Search,
  Settings,
  SlidersHorizontal,
  UserCheck,
  UserSquare2,
  Users,
  AlertCircle,
  Trash2,
  Plus,
  X,
} from 'lucide-react';
import {
  SEED_EMPLOYEES,
  SEED_SITES,
  getInitials,
  getSiteById,
  getSiteName,
} from '../../data/seedCatalog';
import { COMPANY_LOGO_PATH, DEFAULT_CALCULATION_RULES } from '../../lib/config';
import { getSiteColor, sortSitesByDisplayOrder } from '../../lib/siteColors';
import { formatDubaiDateKey } from '../../lib/time';
import { useDubaiClock } from '../../hooks/useDubaiClock';
import { SiteBadge } from '../common/SiteBadge';

type AdminSection =
  | 'today'
  | 'employees'
  | 'employee-details'
  | 'sites'
  | 'schedules'
  | 'deployments'
  | 'leaves'
  | 'corrections'
  | 'reports'
  | 'settings';

const NAV_ITEMS: Array<{
  id: AdminSection;
  label: string;
  group: 'Overview' | 'Operations' | 'System';
  icon: typeof LayoutDashboard;
}> = [
  { id: 'today', label: 'Today', group: 'Overview', icon: LayoutDashboard },
  { id: 'employees', label: 'Employees', group: 'Overview', icon: Users },
  {
    id: 'employee-details',
    label: 'Employee details',
    group: 'Overview',
    icon: UserSquare2,
  },
  { id: 'sites', label: 'Sites', group: 'Operations', icon: Building2 },
  { id: 'schedules', label: 'Schedules', group: 'Operations', icon: CalendarClock },
  { id: 'deployments', label: 'Deployments', group: 'Operations', icon: MapPin },
  { id: 'leaves', label: 'Leaves & holidays', group: 'Operations', icon: CalendarOff },
  { id: 'corrections', label: 'Corrections & log', group: 'System', icon: ClipboardEdit },
  { id: 'reports', label: 'Reports & backup', group: 'System', icon: FileSpreadsheet },
  { id: 'settings', label: 'Rules & settings', group: 'System', icon: Settings },
];

const NAV_GROUPS: Array<'Overview' | 'Operations' | 'System'> = [
  'Overview',
  'Operations',
  'System',
];

export function AdminDashboardView() {
  const { time, date } = useDubaiClock();
  const todayKey = formatDubaiDateKey();
  const currentMonthKey = todayKey.slice(0, 7);

  const [section, setSection] = useState<AdminSection>('today');
  const [rolePerspective, setRolePerspective] = useState<'admin' | 'hr'>('admin');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [siteFilter, setSiteFilter] = useState('all');
  const [selectedEmployeeId, setSelectedEmployeeId] = useState(SEED_EMPLOYEES[13].id);
  const [selectedDate, setSelectedDate] = useState(todayKey);
  const [employeeMonth, setEmployeeMonth] = useState(currentMonthKey);
  const [reportFrom, setReportFrom] = useState(`${currentMonthKey}-01`);
  const [reportTo, setReportTo] = useState(todayKey);
  const [reportSite, setReportSite] = useState('all');
  const [reportEmployee, setReportEmployee] = useState('all');
  const [reportNotice, setReportNotice] = useState<string | null>(null);

  const [deployEmployeeId, setDeployEmployeeId] = useState(SEED_EMPLOYEES[0].id);
  const [deploySiteId, setDeploySiteId] = useState(SEED_SITES[1].id);
  const [deployFrom, setDeployFrom] = useState(todayKey);
  const [deployTo, setDeployTo] = useState(todayKey);
  const [deployStart, setDeployStart] = useState('08:00');
  const [deployEnd, setDeployEnd] = useState('17:00');
  const [deployNote, setDeployNote] = useState('');
  const [deployMessage, setDeployMessage] = useState<string | null>(null);
  const [deploymentsPreview, setDeploymentsPreview] = useState<
    Array<{
      id: string;
      employeeId: string;
      siteId: string;
      fromDate: string;
      toDate: string;
      shiftStart: string;
      shiftEnd: string;
      note: string;
    }>
  >([]);

  const handleAddDeploymentPreview = (e: React.FormEvent) => {
    e.preventDefault();
    if (!deployFrom || !deployTo || deployTo < deployFrom) {
      setDeployMessage('End date must be the same as or after the start date.');
      return;
    }
    const id = `${deployEmployeeId}-${Date.now()}`;
    setDeploymentsPreview((prev) => [
      {
        id,
        employeeId: deployEmployeeId,
        siteId: deploySiteId,
        fromDate: deployFrom,
        toDate: deployTo,
        shiftStart: deployStart,
        shiftEnd: deployEnd,
        note: deployNote.trim(),
      },
      ...prev,
    ]);
    const emp = SEED_EMPLOYEES.find((x) => x.id === deployEmployeeId);
    const siteName = getSiteName(deploySiteId);
    setDeployMessage(
      `Preview added: ${emp?.fullName ?? 'Employee'} deployed to ${siteName} (${deployFrom} to ${deployTo}, ${deployStart}–${deployEnd}). On these dates, their phone QR check will accept ${siteName} instead of their normal site.`
    );
    setDeployNote('');
  };

  const setYesterday = () => {
    const d = new Date(`${todayKey}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() - 1);
    setSelectedDate(d.toISOString().slice(0, 10));
  };

  const applyReportPreset = (preset: 'this-month' | 'last-month' | 'last-7') => {
    const base = new Date(`${todayKey}T12:00:00Z`);
    if (preset === 'this-month') {
      setReportFrom(`${currentMonthKey}-01`);
      setReportTo(todayKey);
    } else if (preset === 'last-7') {
      const start = new Date(base);
      start.setUTCDate(start.getUTCDate() - 6);
      setReportFrom(start.toISOString().slice(0, 10));
      setReportTo(todayKey);
    } else {
      const firstLastMonth = new Date(Date.UTC(base.getUTCFullYear(), base.getUTCMonth() - 1, 1));
      const lastLastMonth = new Date(Date.UTC(base.getUTCFullYear(), base.getUTCMonth(), 0));
      setReportFrom(firstLastMonth.toISOString().slice(0, 10));
      setReportTo(lastLastMonth.toISOString().slice(0, 10));
    }
    setReportNotice(null);
  };

  const filteredEmployees = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return SEED_EMPLOYEES.filter((emp) => {
      const matchesSite = siteFilter === 'all' || emp.primarySiteId === siteFilter;
      const matchesQuery =
        !q ||
        emp.fullName.toLowerCase().includes(q) ||
        emp.username.toLowerCase().includes(q) ||
        getSiteName(emp.primarySiteId).toLowerCase().includes(q);
      return matchesSite && matchesQuery;
    });
  }, [searchQuery, siteFilter]);

  const selectedEmployee =
    SEED_EMPLOYEES.find((e) => e.id === selectedEmployeeId) ?? SEED_EMPLOYEES[0];
  const selectedSite = getSiteById(selectedEmployee.primarySiteId);
  const activeNav = NAV_ITEMS.find((i) => i.id === section) ?? NAV_ITEMS[0];

  const selectEmployeeForDashboard = (id: string) => {
    setSelectedEmployeeId(id);
    setSection('employee-details');
  };

  const handleNavClick = (id: AdminSection) => {
    setSection(id);
    setMobileMenuOpen(false);
  };

  const renderSidebarContent = () => (
    <div className="flex h-full flex-col bg-white border-r border-zinc-200">
      <div className="px-5 py-5 border-b border-zinc-100">
        <img
          src={COMPANY_LOGO_PATH}
          alt="Omnypark Management Services LLC"
          className="logo-crisp h-12 w-full object-contain block"
        />
        <p className="mt-2.5 text-center text-xs font-medium text-zinc-500">
          {rolePerspective === 'admin' ? 'Admin workspace' : 'HR read-only portal'}
        </p>
      </div>

      <div className="flex-1 overflow-y-auto px-3 py-5 space-y-6">
        {NAV_GROUPS.map((group) => (
          <div key={group}>
            <p className="px-3 text-[11px] font-semibold text-zinc-400">{group}</p>
            <div className="mt-1.5 space-y-0.5">
              {NAV_ITEMS.filter((item) => item.group === group).map((item) => {
                const Icon = item.icon;
                const active = section === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleNavClick(item.id)}
                    className={`flex min-h-[38px] w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm transition-colors cursor-pointer ${
                      active
                        ? 'bg-zinc-900 text-white font-semibold'
                        : 'text-zinc-600 font-medium hover:bg-zinc-100 hover:text-zinc-950'
                    }`}
                  >
                    <Icon
                      className={`h-4 w-4 shrink-0 ${
                        active ? 'text-white' : 'text-zinc-400'
                      }`}
                      aria-hidden="true"
                    />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      <div className="p-3 border-t border-zinc-100">
        <div className="grid grid-cols-2 rounded-lg bg-zinc-100 p-1">
          <button
            type="button"
            onClick={() => setRolePerspective('admin')}
            className={`min-h-[32px] rounded-md text-xs font-semibold transition-colors cursor-pointer ${
              rolePerspective === 'admin'
                ? 'bg-white text-zinc-950 shadow-sm'
                : 'text-zinc-500 hover:text-zinc-900'
            }`}
          >
            Admin
          </button>
          <button
            type="button"
            onClick={() => setRolePerspective('hr')}
            className={`min-h-[32px] rounded-md text-xs font-semibold transition-colors cursor-pointer ${
              rolePerspective === 'hr'
                ? 'bg-white text-zinc-950 shadow-sm'
                : 'text-zinc-500 hover:text-zinc-900'
            }`}
          >
            HR
          </button>
        </div>
      </div>
    </div>
  );

  const kpiCards = [
    {
      label: 'Active sites',
      value: String(SEED_SITES.length),
      note: 'Dedicated QR per site',
      icon: Building2,
    },
    {
      label: 'Scheduled staff',
      value: String(SEED_EMPLOYEES.length),
      note: '13 regular · 1 reliever',
      icon: Users,
    },
    {
      label: 'Punched in today',
      value: '—',
      note: 'Live in Phase 5',
      icon: UserCheck,
    },
    {
      label: 'Late / absent',
      value: '—',
      note: 'Live in Phase 6',
      icon: AlertCircle,
    },
  ];

  return (
    <div className="mx-auto w-full max-w-[1440px] px-4 sm:px-6 lg:px-8 py-6">
      <div className="relative overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-[0_1px_3px_rgba(17,24,39,0.04)] min-h-[700px] flex">
        <aside className="hidden lg:block w-64 shrink-0">{renderSidebarContent()}</aside>

        {mobileMenuOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex">
            <div
              className="fixed inset-0 bg-zinc-950/40 backdrop-blur-[1px]"
              onClick={() => setMobileMenuOpen(false)}
              aria-hidden="true"
            />
            <aside className="relative z-10 w-68 max-w-[82vw] bg-white shadow-xl">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close navigation menu"
                className="absolute right-2 top-3 z-20 flex h-9 w-9 items-center justify-center rounded-lg text-zinc-500 hover:bg-zinc-100 cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
              {renderSidebarContent()}
            </aside>
          </div>
        )}

        <div className="flex-1 min-w-0 flex flex-col">
          <header className="flex h-16 items-center justify-between gap-4 border-b border-zinc-200 px-4 sm:px-6 lg:px-8 bg-white">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                aria-label="Open navigation menu"
                className="lg:hidden flex h-10 w-10 items-center justify-center rounded-lg border border-zinc-200 text-zinc-700 hover:bg-zinc-50 shrink-0 cursor-pointer"
              >
                <Menu className="h-4 w-4" aria-hidden="true" />
              </button>
              <div className="flex items-center gap-2 text-sm min-w-0">
                <span className="hidden sm:inline text-zinc-400">
                  {rolePerspective === 'admin' ? 'Admin' : 'HR'}
                </span>
                <span className="hidden sm:inline text-zinc-300">/</span>
                <h1 className="font-display text-base font-bold text-zinc-950 truncate">
                  {activeNav.label}
                </h1>
              </div>
            </div>

            <div className="flex items-center gap-4 shrink-0">
              <span className="hidden sm:inline num-strong text-xs text-zinc-800">
                {time} <span className="font-sans font-medium text-zinc-400">· Asia/Dubai</span>
              </span>
              {rolePerspective === 'hr' && (
                <span className="text-xs font-semibold text-zinc-500 whitespace-nowrap">
                  Read-only access
                </span>
              )}
              {rolePerspective === 'admin' && (
                <button
                  type="button"
                  onClick={() => setSection('corrections')}
                  className="min-h-[36px] rounded-lg bg-emerald-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Manual entry
                </button>
              )}
            </div>
          </header>

          <div className="flex-1 p-4 sm:p-6 lg:p-8 bg-[#f8f9fa]">
            {section === 'today' && (
              <div className="space-y-6">
                <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
                  <div>
                    <h2 className="text-2xl font-bold tracking-tight text-zinc-950">
                      {selectedDate === todayKey ? 'Today by site' : 'Attendance by site'}
                    </h2>
                    <p className="mt-1 text-sm text-zinc-500">
                      {selectedDate === todayKey
                        ? `${date} · Switch dates to inspect any previous day.`
                        : `Viewing previous date: ${selectedDate} (Asia/Dubai)`}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setSelectedDate(todayKey)}
                      className={`min-h-[38px] rounded-lg px-3 py-1.5 text-xs font-semibold border transition-colors cursor-pointer ${
                        selectedDate === todayKey
                          ? 'bg-zinc-900 text-white border-zinc-900'
                          : 'bg-white text-zinc-700 border-zinc-200 hover:bg-zinc-50'
                      }`}
                    >
                      Today
                    </button>
                    <button
                      type="button"
                      onClick={setYesterday}
                      className="min-h-[38px] rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 transition-colors cursor-pointer"
                    >
                      Yesterday
                    </button>
                    <div className="relative flex items-center">
                      <Calendar
                        className="pointer-events-none absolute left-3 h-3.5 w-3.5 text-zinc-400"
                        aria-hidden="true"
                      />
                      <input
                        type="date"
                        aria-label="Select attendance date"
                        max={todayKey}
                        value={selectedDate}
                        onChange={(e) => {
                          if (e.target.value) setSelectedDate(e.target.value);
                        }}
                        className="h-[38px] rounded-lg border border-zinc-200 bg-white pl-9 pr-3 font-mono text-xs font-semibold text-zinc-800 focus:border-zinc-900 focus:outline-none"
                      />
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                  {kpiCards.map((kpi) => {
                    const Icon = kpi.icon;
                    return (
                      <div
                        key={kpi.label}
                        className="rounded-xl border border-zinc-200 bg-white p-5 text-center flex flex-col items-center justify-center"
                      >
                        <div className="flex items-center justify-center gap-2">
                          <Icon className="h-4 w-4 text-zinc-400 shrink-0" aria-hidden="true" />
                          <p className="text-xs font-medium text-zinc-500">{kpi.label}</p>
                        </div>
                        <p className="mt-3 num-kpi text-[32px] text-zinc-950">
                          {kpi.value}
                        </p>
                        <p className="mt-1.5 text-xs text-zinc-500">{kpi.note}</p>
                      </div>
                    );
                  })}
                </div>

                <div className="rounded-xl border border-zinc-200 bg-white overflow-hidden">
                  <div className="px-6 py-4 border-b border-zinc-200 flex items-center justify-between gap-4">
                    <h3 className="text-sm font-bold text-zinc-950">Sites overview</h3>
                    <button
                      type="button"
                      onClick={() => setSection('schedules')}
                      className="text-xs font-semibold text-emerald-700 hover:text-emerald-800 whitespace-nowrap cursor-pointer"
                    >
                      View all schedules
                    </button>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead className="bg-zinc-50 text-xs font-semibold text-zinc-500 border-b border-zinc-200">
                        <tr>
                          <th className="py-3 px-6">Site</th>
                          <th className="py-3 px-4 text-center">Assigned staff</th>
                          {rolePerspective === 'admin' && (
                            <th className="py-3 px-4 text-center">Radius</th>
                          )}
                          <th className="py-3 px-4">Attendance mode</th>
                          <th className="py-3 px-6 text-right">Overtime policy</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-zinc-100">
                        {sortSitesByDisplayOrder(
                          SEED_SITES.map((s) => ({ ...s, slug: s.id }))
                        ).map((site) => {
                          const staffCount = SEED_EMPLOYEES.filter(
                            (e) => e.primarySiteId === site.id
                          ).length;
                          const isOffice = site.id === 'omnypark-office';
                          return (
                            <tr
                              key={site.id}
                              className="hover:bg-zinc-50 transition-colors"
                            >
                              <td className="py-4 px-6">
                                <SiteBadge name={site.name} />
                              </td>
                              <td className="py-4 px-4 text-center num-strong text-zinc-950">
                                {staffCount}
                              </td>
                              {rolePerspective === 'admin' && (
                                <td className="py-4 px-4 text-center num-strong text-zinc-700">
                                  {site.radiusMeters} m
                                </td>
                              )}
                              <td className="py-4 px-4 text-zinc-600">
                                {isOffice
                                  ? rolePerspective === 'admin'
                                    ? 'QR + manual visit entry'
                                    : 'Manual visits enabled'
                                  : rolePerspective === 'admin'
                                    ? 'Dedicated site QR + GPS'
                                    : 'Standard shift'}
                              </td>
                              <td className="py-4 px-6 text-right text-xs font-semibold text-zinc-700">
                                {site.overtimeEnabled ? 'Above 10h (max 2h)' : 'No overtime'}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}

            {section === 'employees' && (
              <div className="space-y-6">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <h2 className="text-2xl font-bold tracking-tight text-zinc-950">
                      Employees
                    </h2>
                    <p className="mt-1 text-sm text-zinc-500">
                      Select any employee to open their dedicated Employee Details Dashboard.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="relative">
                      <Search
                        className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400"
                        aria-hidden="true"
                      />
                      <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Search name or username…"
                        className="h-10 w-60 rounded-lg border border-zinc-200 bg-white pl-9 pr-3 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-900 focus:outline-none"
                      />
                    </div>
                    <select
                      aria-label="Filter by site"
                      value={siteFilter}
                      onChange={(e) => setSiteFilter(e.target.value)}
                      className="h-10 rounded-lg border border-zinc-200 bg-white px-3 text-sm text-zinc-700 focus:border-zinc-900 focus:outline-none"
                    >
                      <option value="all">All sites</option>
                      {SEED_SITES.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="rounded-xl border border-zinc-200 bg-white overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead className="bg-zinc-50 text-xs font-semibold text-zinc-500 border-b border-zinc-200">
                        <tr>
                          <th className="py-3 px-6">Employee</th>
                          <th className="py-3 px-4">Username</th>
                          <th className="py-3 px-4">Primary site</th>
                          <th className="py-3 px-4">Weekly schedule</th>
                          <th className="py-3 px-6 text-right">Details</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-zinc-100">
                        {filteredEmployees.map((emp) => {
                          const site = getSiteById(emp.primarySiteId);
                          return (
                            <tr
                              key={emp.id}
                              onClick={() => selectEmployeeForDashboard(emp.id)}
                              className="hover:bg-zinc-50 transition-colors cursor-pointer"
                            >
                              <td className="py-3.5 px-6">
                                <div className="flex items-center gap-3">
                                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-zinc-100 text-xs font-semibold text-zinc-700">
                                    {getInitials(emp.fullName)}
                                  </span>
                                  <span className="font-semibold text-zinc-900">
                                    {emp.fullName}
                                  </span>
                                </div>
                              </td>
                              <td className="py-3.5 px-4 font-mono text-xs text-zinc-600">
                                {emp.username}
                              </td>
                              <td className="py-3.5 px-4">
                                <SiteBadge name={site.name} compact />
                              </td>
                              <td className="py-3.5 px-4 text-zinc-600">
                                {emp.scheduleSummary}
                              </td>
                              <td className="py-3.5 px-6 text-right">
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    selectEmployeeForDashboard(emp.id);
                                  }}
                                  className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:text-emerald-800 whitespace-nowrap cursor-pointer"
                                >
                                  <span>Open</span>
                                  <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                        {filteredEmployees.length === 0 && (
                          <tr>
                            <td
                              colSpan={5}
                              className="py-10 px-6 text-center text-sm text-zinc-500"
                            >
                              No employees match your filter.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}

            {section === 'employee-details' && (
              <div className="space-y-6">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-center gap-4">
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-zinc-900 text-sm font-bold text-white">
                      {getInitials(selectedEmployee.fullName)}
                    </div>
                    <div>
                      <h2 className="text-xl font-bold tracking-tight text-zinc-950">
                        {selectedEmployee.fullName}
                      </h2>
                      <p className="mt-0.5 text-sm text-zinc-500">
                        <span className="font-mono text-xs">{selectedEmployee.username}</span> ·{' '}
                        {selectedSite.name} ·{' '}
                        {selectedEmployee.isReliever ? 'Reliever' : 'Regular staff'}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="month"
                      aria-label="Select employee report month"
                      max={currentMonthKey}
                      value={employeeMonth}
                      onChange={(e) => {
                        if (e.target.value) setEmployeeMonth(e.target.value);
                      }}
                      className="h-10 rounded-lg border border-zinc-200 bg-white px-3 font-mono text-xs font-semibold text-zinc-800 focus:border-zinc-900 focus:outline-none"
                    />
                    <select
                      aria-label="Choose employee"
                      value={selectedEmployeeId}
                      onChange={(e) => setSelectedEmployeeId(e.target.value)}
                      className="h-10 rounded-lg border border-zinc-200 bg-white px-3 text-sm font-medium text-zinc-800 focus:border-zinc-900 focus:outline-none"
                    >
                      {SEED_EMPLOYEES.map((emp) => (
                        <option key={emp.id} value={emp.id}>
                          {emp.fullName}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                  {[
                    { label: 'Present days', value: '—' },
                    { label: 'Late arrivals', value: '—' },
                    { label: 'Worked hours', value: '—' },
                    { label: 'Overtime hours', value: '—' },
                  ].map((stat) => (
                    <div
                      key={stat.label}
                      className="rounded-xl border border-zinc-200 bg-white p-5 text-center flex flex-col items-center justify-center"
                    >
                      <p className="text-xs font-medium text-zinc-500">{stat.label}</p>
                      <p className="mt-2 num-kpi text-[28px] text-zinc-950">
                        {stat.value}
                      </p>
                      <p className="mt-1 text-[11px] text-zinc-400">
                        {employeeMonth} · Phase 6
                      </p>
                    </div>
                  ))}
                </div>

                <div className="grid gap-6 lg:grid-cols-12">
                  <div className="lg:col-span-6 rounded-xl border border-zinc-200 bg-white overflow-hidden">
                    <div className="px-6 py-4 border-b border-zinc-200">
                      <h3 className="text-sm font-bold text-zinc-950">
                        Weekly shift schedule
                      </h3>
                    </div>
                    <div className="divide-y divide-zinc-100">
                      {selectedEmployee.weeklyPattern.map((row) => (
                        <div
                          key={row.day}
                          className="grid grid-cols-12 items-center px-6 py-3.5 text-sm"
                        >
                          <span className="col-span-2 font-semibold text-zinc-900">
                            {row.day}
                          </span>
                          <span
                            className={`col-span-6 ${
                              row.isOff ? 'text-zinc-400' : 'text-zinc-700'
                            }`}
                          >
                            {row.isOff ? 'Weekly off' : row.site}
                          </span>
                          <span className="col-span-4 text-right font-mono text-xs font-semibold text-zinc-900 tabular-nums">
                            {row.isOff ? '—' : row.shift}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="lg:col-span-6 rounded-xl border border-dashed border-zinc-300 bg-white p-8 flex flex-col items-center justify-center text-center">
                    <SlidersHorizontal
                      className="h-7 w-7 text-zinc-300"
                      aria-hidden="true"
                    />
                    <h3 className="mt-3 text-sm font-bold text-zinc-900">
                      Attendance history connects in Phase 6
                    </h3>
                    <p className="mt-1.5 max-w-sm text-xs leading-5 text-zinc-500">
                      Daily punch times, manual office visits, lost/damaged phone entries,
                      absent/half-day marks, deployments, and leaves for {selectedEmployee.fullName}.
                    </p>
                  </div>
                </div>
              </div>
            )}

            {section === 'sites' && (
              <div className="space-y-6">
                <div>
                  <h2 className="text-2xl font-bold tracking-tight text-zinc-950">
                    {rolePerspective === 'admin' ? 'Sites & GPS' : 'Sites'}
                  </h2>
                  <p className="mt-1 text-sm text-zinc-500">
                    {rolePerspective === 'admin'
                      ? 'Each site has its own unique QR code and GPS radius. Omnypark Office also supports quick Admin manual entries for direct Operations Manager visits.'
                      : 'Site directory, assigned staff counts, and overtime policies.'}
                  </p>
                </div>

                {rolePerspective === 'hr' ? (
                  <div className="grid grid-cols-2 gap-4 items-stretch">
                    {sortSitesByDisplayOrder(
                      SEED_SITES.map((s) => ({ ...s, slug: s.id }))
                    ).map((site) => {
                      const staffCount = SEED_EMPLOYEES.filter(
                        (e) => e.primarySiteId === site.id
                      ).length;
                      const color = getSiteColor(site.name);
                      return (
                        <div
                          key={site.id}
                          className="h-full rounded-xl border border-zinc-200/90 bg-white overflow-hidden flex flex-col"
                        >
                          <div className={`h-[3px] w-full shrink-0 ${color.bar}`} aria-hidden="true" />
                          <div className={`px-5 pt-4 pb-3 border-b border-zinc-100 flex items-center justify-center gap-2.5 ${color.rowTint}`}>
                            <span
                              aria-hidden="true"
                              className={`h-2.5 w-2.5 rounded-full shrink-0 ${color.dot}`}
                            />
                            <span className="text-base sm:text-lg font-bold tracking-[-0.02em] text-zinc-950">
                              {site.name}
                            </span>
                            <span
                              className={`inline-flex items-center justify-center rounded-full border min-w-[30px] h-[26px] px-2.5 num-strong text-xs leading-none ${color.softBg} ${color.softText} ${color.softBorder}`}
                            >
                              {staffCount}
                            </span>
                          </div>
                          <div className="p-5 flex-1 flex flex-col items-center justify-between text-center gap-3">
                            <div className="flex flex-col items-center justify-center gap-2">
                              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200/90 bg-emerald-50 px-3 py-1 text-[11px] font-semibold text-emerald-800">
                                <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                                Active site
                              </span>
                              <span className="text-xs font-medium text-zinc-500">
                                {staffCount} assigned staff
                              </span>
                            </div>
                            <p className="inline-flex items-center rounded-full border border-zinc-200/80 bg-zinc-50 px-3 py-1 text-xs font-medium text-zinc-600">
                              {site.overtimeEnabled
                                ? 'OT above 10h (max 2h)'
                                : site.id === 'omnypark-office'
                                  ? 'Manual visits enabled'
                                  : 'Standard shift'}
                            </p>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="rounded-xl border border-zinc-200 bg-white overflow-hidden">
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-sm">
                        <thead className="bg-zinc-50 text-xs font-semibold text-zinc-500 border-b border-zinc-200">
                          <tr>
                            <th className="py-3 px-6">Site name</th>
                            <th className="py-3 px-4">GPS coordinates</th>
                            <th className="py-3 px-4 text-center">Radius</th>
                            <th className="py-3 px-6">Notes</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-zinc-100">
                          {sortSitesByDisplayOrder(
                            SEED_SITES.map((s) => ({ ...s, slug: s.id }))
                          ).map((site) => (
                            <tr key={site.id} className="hover:bg-zinc-50">
                              <td className="py-4 px-6">
                                <SiteBadge name={site.name} />
                              </td>
                              <td className="py-4 px-4 text-xs text-zinc-400">
                                To be added by Admin
                              </td>
                              <td className="py-4 px-4 text-center num-strong text-zinc-950">
                                {site.radiusMeters} m
                              </td>
                              <td className="py-4 px-6 text-zinc-600">{site.note}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </div>
            )}

            {section === 'schedules' && (
              <div className="space-y-6">
                <div>
                  <h2 className="text-2xl font-bold tracking-tight text-zinc-950">
                    Schedules
                  </h2>
                  <p className="mt-1 text-sm text-zinc-500">
                    Stored per employee and weekday. Night shifts belong to the date they start.
                  </p>
                </div>

                <div className="rounded-xl border border-zinc-200 bg-white overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead className="bg-zinc-50 text-xs font-semibold text-zinc-500 border-b border-zinc-200">
                        <tr>
                          <th className="py-3 px-6">Employee</th>
                          <th className="py-3 px-4">Primary site</th>
                          <th className="py-3 px-4">Shift</th>
                          <th className="py-3 px-6">Weekly off</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-zinc-100">
                        {SEED_EMPLOYEES.map((emp) => {
                          const site = getSiteById(emp.primarySiteId);
                          return (
                            <tr
                              key={emp.id}
                              onClick={() => selectEmployeeForDashboard(emp.id)}
                              className="hover:bg-zinc-50 cursor-pointer transition-colors"
                            >
                              <td className="py-3.5 px-6 font-semibold text-zinc-900">
                                {emp.fullName}
                              </td>
                              <td className="py-3.5 px-4">
                                <SiteBadge name={site.name} compact />
                              </td>
                              <td className="py-3.5 px-4 num-strong text-xs text-zinc-950">
                                {emp.shiftLabel}
                              </td>
                              <td className="py-3.5 px-6 text-zinc-600">{emp.weeklyOff}</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}

            {section === 'corrections' && (
              <div className="space-y-6 max-w-3xl">
                <div>
                  <h2 className="text-2xl font-bold tracking-tight text-zinc-950">
                    Manual attendance &amp; audit log
                  </h2>
                  <p className="mt-1 text-sm text-zinc-500">
                    Built specifically for your real-world workflows. Every manual entry
                    requires a reason, is clearly marked <strong className="text-zinc-900">Manual</strong>,
                    and is permanently recorded in an uneditable audit log.
                  </p>
                </div>

                <div className="rounded-xl border border-zinc-200 bg-white divide-y divide-zinc-100">
                  <div className="p-6">
                    <h3 className="text-sm font-bold text-zinc-950">
                      1. Omnypark Office direct visits
                    </h3>
                    <p className="mt-1.5 text-sm leading-6 text-zinc-600">
                      When office staff or the Operations Manager visit sites directly without
                      scanning the office QR, Admin can add attendance manually for one day or
                      multiple dates with a short reason (for example, &ldquo;Direct site visit&rdquo;).
                    </p>
                  </div>
                  <div className="p-6">
                    <h3 className="text-sm font-bold text-zinc-950">
                      2. Lost or damaged phone recovery
                    </h3>
                    <p className="mt-1.5 text-sm leading-6 text-zinc-600">
                      For any employee who cannot scan due to a lost, broken, or dead phone,
                      Admin can add or edit punch-in/punch-out times for a single day or a
                      date range. Reports automatically separate QR punches from Manual entries.
                    </p>
                  </div>
                  <div className="p-6 bg-zinc-50/70">
                    <p className="text-xs text-zinc-500">
                      Live manual entry forms and the immutable audit log table connect to
                      Supabase in Phase 6.
                    </p>
                  </div>
                </div>
              </div>
            )}

            {section === 'settings' && (
              <div className="space-y-6 max-w-3xl">
                <div>
                  <h2 className="text-2xl font-bold tracking-tight text-zinc-950">
                    Calculation rules &amp; settings
                  </h2>
                  <p className="mt-1 text-sm text-zinc-500">
                    Stored in the Supabase <span className="font-mono font-semibold text-zinc-900">settings</span> table so Admin can adjust rules without changing code.
                  </p>
                </div>

                <div className="rounded-xl border border-zinc-200 bg-white divide-y divide-zinc-100 overflow-hidden">
                  {[
                    ['Time zone', DEFAULT_CALCULATION_RULES.timezone],
                    ['Late grace period', `${DEFAULT_CALCULATION_RULES.lateGraceMinutes} minutes`],
                    [
                      'Early departure grace period',
                      `${DEFAULT_CALCULATION_RULES.earlyDepartureGraceMinutes} minutes`,
                    ],
                    [
                      'Half-day threshold',
                      `Worked less than ${DEFAULT_CALCULATION_RULES.halfDayThresholdPercent}% of shift`,
                    ],
                    [
                      'Worked hours cap',
                      'Ignores time before start and after scheduled shift end',
                    ],
                    [
                      'Souq Extra DIP overtime',
                      `Above ${DEFAULT_CALCULATION_RULES.souqOvertimeAfterHours}h, max ${DEFAULT_CALCULATION_RULES.souqOvertimeMaxHours}h per shift`,
                    ],
                    [
                      'Missing punch-out cutoff',
                      `${DEFAULT_CALCULATION_RULES.missingPunchOutHoursAfterShiftEnd} hours past shift end`,
                    ],
                    [
                      'Duplicate scan window',
                      `${DEFAULT_CALCULATION_RULES.duplicateScanSeconds} seconds`,
                    ],
                    [
                      'QR refresh / token validity',
                      `${DEFAULT_CALCULATION_RULES.qrRefreshSeconds}s refresh · ${DEFAULT_CALCULATION_RULES.qrValiditySeconds}s expiry`,
                    ],
                    [
                      'GPS accuracy / default radius',
                      `Reject worse than ${DEFAULT_CALCULATION_RULES.maxGpsAccuracyMeters} m · Default ${DEFAULT_CALCULATION_RULES.defaultSiteRadiusMeters} m`,
                    ],
                  ].map(([label, value]) => (
                    <div
                      key={label}
                      className="flex flex-col gap-1 px-6 py-4 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <span className="text-sm text-zinc-600">{label}</span>
                      <span className="text-sm font-semibold text-zinc-950 tabular-nums">
                        {value}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {section === 'reports' && (
              <div className="space-y-6">
                <div>
                  <h2 className="text-2xl font-bold tracking-tight text-zinc-950">
                    Attendance reports &amp; backup
                  </h2>
                  <p className="mt-1 text-sm text-zinc-500">
                    View and export attendance from any previous date, custom date range,
                    month, site, or employee.
                  </p>
                </div>

                <div className="rounded-xl border border-zinc-200 bg-white p-6 space-y-5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-semibold text-zinc-500 mr-1">
                      Quick range:
                    </span>
                    <button
                      type="button"
                      onClick={() => applyReportPreset('last-7')}
                      className="min-h-[34px] rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 cursor-pointer"
                    >
                      Last 7 days
                    </button>
                    <button
                      type="button"
                      onClick={() => applyReportPreset('this-month')}
                      className="min-h-[34px] rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 cursor-pointer"
                    >
                      This month
                    </button>
                    <button
                      type="button"
                      onClick={() => applyReportPreset('last-month')}
                      className="min-h-[34px] rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 cursor-pointer"
                    >
                      Last month
                    </button>
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    <div>
                      <label
                        htmlFor="report-from"
                        className="block text-xs font-semibold text-zinc-600"
                      >
                        From date
                      </label>
                      <input
                        id="report-from"
                        type="date"
                        max={reportTo || todayKey}
                        value={reportFrom}
                        onChange={(e) => setReportFrom(e.target.value)}
                        className="mt-1.5 h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 font-mono text-xs font-semibold text-zinc-800 focus:border-zinc-900 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="report-to"
                        className="block text-xs font-semibold text-zinc-600"
                      >
                        To date
                      </label>
                      <input
                        id="report-to"
                        type="date"
                        min={reportFrom}
                        max={todayKey}
                        value={reportTo}
                        onChange={(e) => setReportTo(e.target.value)}
                        className="mt-1.5 h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 font-mono text-xs font-semibold text-zinc-800 focus:border-zinc-900 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="report-site"
                        className="block text-xs font-semibold text-zinc-600"
                      >
                        Site
                      </label>
                      <select
                        id="report-site"
                        value={reportSite}
                        onChange={(e) => setReportSite(e.target.value)}
                        className="mt-1.5 h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 text-sm text-zinc-800 focus:border-zinc-900 focus:outline-none"
                      >
                        <option value="all">All sites</option>
                        {SEED_SITES.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label
                        htmlFor="report-employee"
                        className="block text-xs font-semibold text-zinc-600"
                      >
                        Employee
                      </label>
                      <select
                        id="report-employee"
                        value={reportEmployee}
                        onChange={(e) => setReportEmployee(e.target.value)}
                        className="mt-1.5 h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 text-sm text-zinc-800 focus:border-zinc-900 focus:outline-none"
                      >
                        <option value="all">All employees</option>
                        {SEED_EMPLOYEES.map((emp) => (
                          <option key={emp.id} value={emp.id}>
                            {emp.fullName}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-zinc-100">
                    <p className="text-xs text-zinc-500">
                      Selected range:{' '}
                      <span className="font-mono font-semibold text-zinc-900">
                        {reportFrom} → {reportTo}
                      </span>
                    </p>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setReportNotice(
                            `Excel export (${reportFrom} to ${reportTo}) connects to live Supabase data in Phase 7.`
                          )
                        }
                        className="min-h-[38px] inline-flex items-center gap-2 rounded-lg border border-zinc-200 bg-white px-3.5 py-2 text-xs font-semibold text-zinc-800 hover:bg-zinc-50 cursor-pointer"
                      >
                        <Download className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Download Excel</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setReportNotice(
                            `PDF export (${reportFrom} to ${reportTo}) connects to live Supabase data in Phase 7.`
                          )
                        }
                        className="min-h-[38px] inline-flex items-center gap-2 rounded-lg bg-zinc-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-zinc-800 cursor-pointer"
                      >
                        <Download className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Download PDF</span>
                      </button>
                      {rolePerspective === 'admin' && (
                        <button
                          type="button"
                          onClick={() =>
                            setReportNotice(
                              'Full JSON backup export (Admin only) connects in Phase 7.'
                            )
                          }
                          className="min-h-[38px] inline-flex items-center gap-2 rounded-lg bg-emerald-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-800 cursor-pointer"
                        >
                          <Download className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Export all data</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {reportNotice && (
                    <div className="rounded-lg border border-zinc-200 bg-zinc-50 px-4 py-3 text-xs text-zinc-700">
                      {reportNotice}
                    </div>
                  )}
                </div>

                <div className="rounded-xl border border-dashed border-zinc-300 bg-white p-8 text-center">
                  <h3 className="text-sm font-bold text-zinc-900">
                    Past attendance rows appear here after Phase 5 &amp; 6
                  </h3>
                  <p className="mt-1.5 text-xs text-zinc-500">
                    Includes present days, absences, half days, late, early departures, worked
                    hours, Souq Extra DIP overtime, leaves, and manual entries.
                  </p>
                </div>
              </div>
            )}

            {section === 'deployments' && (
              <div className="space-y-6">
                <div>
                  <h2 className="text-2xl font-bold tracking-tight text-zinc-950">
                    Deployments
                  </h2>
                  <p className="mt-1 text-sm text-zinc-500">
                    Assign any employee to another site in advance. During those dates, the
                    deployment overrides their normal schedule and the target site&apos;s QR
                    code will automatically work for them.
                  </p>
                </div>

                {rolePerspective === 'hr' && (
                  <div className="rounded-xl border border-zinc-200 bg-zinc-50 px-5 py-4 text-sm text-zinc-600">
                    HR has read-only access. Only Admin can create, edit, or cancel deployments.
                  </div>
                )}

                {rolePerspective === 'admin' && (
                  <form
                    onSubmit={handleAddDeploymentPreview}
                    className="rounded-xl border border-zinc-200 bg-white p-6 space-y-5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-sm font-bold text-zinc-950">
                        Schedule an advance deployment
                      </h3>
                      <span className="text-xs text-zinc-400">
                        UI preview · Live save connects in Phase 6
                      </span>
                    </div>

                    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                      <div>
                        <label
                          htmlFor="deploy-employee"
                          className="block text-xs font-semibold text-zinc-600"
                        >
                          Employee
                        </label>
                        <select
                          id="deploy-employee"
                          value={deployEmployeeId}
                          onChange={(e) => setDeployEmployeeId(e.target.value)}
                          className="mt-1.5 h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 text-sm font-medium text-zinc-900 focus:border-zinc-900 focus:outline-none"
                        >
                          {SEED_EMPLOYEES.map((emp) => (
                            <option key={emp.id} value={emp.id}>
                              {emp.fullName}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label
                          htmlFor="deploy-site"
                          className="block text-xs font-semibold text-zinc-600"
                        >
                          Deploy to site (QR accepted here)
                        </label>
                        <select
                          id="deploy-site"
                          value={deploySiteId}
                          onChange={(e) => setDeploySiteId(e.target.value)}
                          className="mt-1.5 h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 text-sm font-medium text-zinc-900 focus:border-zinc-900 focus:outline-none"
                        >
                          {SEED_SITES.map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.name}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label
                          htmlFor="deploy-note"
                          className="block text-xs font-semibold text-zinc-600"
                        >
                          Reason / note (optional)
                        </label>
                        <input
                          id="deploy-note"
                          type="text"
                          value={deployNote}
                          onChange={(e) => setDeployNote(e.target.value)}
                          placeholder="e.g. Covering leave"
                          className="mt-1.5 h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-900 focus:outline-none"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="deploy-from"
                          className="block text-xs font-semibold text-zinc-600"
                        >
                          From date
                        </label>
                        <input
                          id="deploy-from"
                          type="date"
                          value={deployFrom}
                          onChange={(e) => {
                            setDeployFrom(e.target.value);
                            if (deployTo < e.target.value) setDeployTo(e.target.value);
                          }}
                          className="mt-1.5 h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 font-mono text-xs font-semibold text-zinc-800 focus:border-zinc-900 focus:outline-none"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="deploy-to"
                          className="block text-xs font-semibold text-zinc-600"
                        >
                          To date
                        </label>
                        <input
                          id="deploy-to"
                          type="date"
                          min={deployFrom}
                          value={deployTo}
                          onChange={(e) => setDeployTo(e.target.value)}
                          className="mt-1.5 h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 font-mono text-xs font-semibold text-zinc-800 focus:border-zinc-900 focus:outline-none"
                        />
                      </div>

                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label
                            htmlFor="deploy-start"
                            className="block text-xs font-semibold text-zinc-600"
                          >
                            Shift start
                          </label>
                          <input
                            id="deploy-start"
                            type="time"
                            value={deployStart}
                            onChange={(e) => setDeployStart(e.target.value)}
                            className="mt-1.5 h-10 w-full rounded-lg border border-zinc-200 bg-white px-2.5 font-mono text-xs font-semibold text-zinc-800 focus:border-zinc-900 focus:outline-none"
                          />
                        </div>
                        <div>
                          <label
                            htmlFor="deploy-end"
                            className="block text-xs font-semibold text-zinc-600"
                          >
                            Shift end
                          </label>
                          <input
                            id="deploy-end"
                            type="time"
                            value={deployEnd}
                            onChange={(e) => setDeployEnd(e.target.value)}
                            className="mt-1.5 h-10 w-full rounded-lg border border-zinc-200 bg-white px-2.5 font-mono text-xs font-semibold text-zinc-800 focus:border-zinc-900 focus:outline-none"
                          />
                        </div>
                      </div>
                    </div>

                    {deployMessage && (
                      <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs leading-5 text-emerald-900">
                        {deployMessage}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-zinc-100">
                      <p className="text-xs text-zinc-500">
                        Night shifts (e.g. 19:00–07:00) belong to the start date and accept
                        punch-out the next morning. If deployed to Souq Extra DIP, OT rules apply.
                      </p>
                      <button
                        type="submit"
                        className="min-h-[40px] inline-flex items-center gap-2 rounded-lg bg-emerald-700 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <Plus className="h-4 w-4" aria-hidden="true" />
                        <span>Add deployment preview</span>
                      </button>
                    </div>
                  </form>
                )}

                <div className="rounded-xl border border-zinc-200 bg-white overflow-hidden">
                  <div className="px-6 py-4 border-b border-zinc-200 flex items-center justify-between gap-4">
                    <h3 className="text-sm font-bold text-zinc-950">
                      Scheduled deployments (preview)
                    </h3>
                    <span className="font-mono text-xs text-zinc-500 tabular-nums">
                      {deploymentsPreview.length}
                    </span>
                  </div>

                  {deploymentsPreview.length === 0 ? (
                    <div className="p-8 text-center text-sm text-zinc-500">
                      No preview deployments added yet. Use the form above to test scheduling
                      an employee to another site in advance.
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-sm">
                        <thead className="bg-zinc-50 text-xs font-semibold text-zinc-500 border-b border-zinc-200">
                          <tr>
                            <th className="py-3 px-6">Employee</th>
                            <th className="py-3 px-4">Deployed site</th>
                            <th className="py-3 px-4">Dates</th>
                            <th className="py-3 px-4">Shift</th>
                            <th className="py-3 px-4">Note</th>
                            {rolePerspective === 'admin' && (
                              <th className="py-3 px-6 text-right">Remove</th>
                            )}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-zinc-100">
                          {deploymentsPreview.map((item) => {
                            const emp = SEED_EMPLOYEES.find((x) => x.id === item.employeeId);
                            const site = getSiteById(item.siteId);
                            return (
                              <tr key={item.id} className="hover:bg-zinc-50">
                                <td className="py-3.5 px-6 font-semibold text-zinc-900">
                                  {emp?.fullName ?? item.employeeId}
                                </td>
                                <td className="py-3.5 px-4">
                                  <div className="flex items-center gap-2 text-zinc-800">
                                    <span
                                      className={`h-1.5 w-1.5 rounded-full shrink-0 ${site.dotColorClass}`}
                                      aria-hidden="true"
                                    />
                                    <span>{site.name}</span>
                                  </div>
                                </td>
                                <td className="py-3.5 px-4 font-mono text-xs text-zinc-700 tabular-nums">
                                  {item.fromDate} → {item.toDate}
                                </td>
                                <td className="py-3.5 px-4 font-mono text-xs font-semibold text-zinc-900 tabular-nums">
                                  {item.shiftStart}–{item.shiftEnd}
                                </td>
                                <td className="py-3.5 px-4 text-xs text-zinc-500">
                                  {item.note || '—'}
                                </td>
                                {rolePerspective === 'admin' && (
                                  <td className="py-3.5 px-6 text-right">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setDeploymentsPreview((prev) =>
                                          prev.filter((d) => d.id !== item.id)
                                        )
                                      }
                                      aria-label="Remove preview deployment"
                                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-zinc-400 hover:bg-zinc-100 hover:text-zinc-900 cursor-pointer"
                                    >
                                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                                    </button>
                                  </td>
                                )}
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>
            )}

            {section === 'leaves' && (
              <div className="rounded-xl border border-dashed border-zinc-300 bg-white p-10 text-center max-w-2xl">
                <h2 className="text-lg font-bold text-zinc-950">{activeNav.label}</h2>
                <p className="mt-2 text-sm leading-6 text-zinc-500">
                  Leave types, employee leave entries, and manually added public holidays
                  connect to Supabase in Phase 6.
                </p>
                <button
                  type="button"
                  onClick={() => setSection('today')}
                  className="mt-6 min-h-[40px] rounded-lg bg-zinc-900 px-4 py-2 text-sm font-semibold text-white hover:bg-zinc-800 transition-colors cursor-pointer"
                >
                  Back to Today overview
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
