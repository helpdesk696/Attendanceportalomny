import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Building2,
  CalendarClock,
  CalendarOff,
  ChevronRight,
  ClipboardEdit,
  FileSpreadsheet,
  KeyRound,
  LayoutDashboard,
  Loader2,
  LogOut,
  MapPinPlus,
  Menu,
  QrCode,
  Search,
  Settings,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useDubaiClock } from '../../hooks/useDubaiClock';
import type {
  DbAttendanceRow,
  DbDeploymentRow,
  DbHolidayRow,
  DbLeaveRow,
} from '../../lib/attendanceCalc';
import {
  COMPANY_LOGO_PATH,
  LEGAL_COPYRIGHT_SHORT,
  LEGAL_TRADEMARK_NOTICE,
  ROLE_LABELS,
} from '../../lib/config';
import { getSiteColor, sortSitesByDisplayOrder } from '../../lib/siteColors';
import { supabase } from '../../lib/supabase';
import type {
  EmployeeRecord,
  Profile,
  ScheduleRecord,
  SiteRecord,
  UserRole,
} from '../../types/attendance';
import { SiteBadge } from '../common/SiteBadge';
import { AccountsManager } from './AccountsManager';
import { PWAInstallButton } from '../common/PWAInstallButton';
import { DeploymentsManager } from './DeploymentsManager';
import { LeavesHolidaysManager, type DbLeaveType } from './LeavesHolidaysManager';
import { LiveEmployeeDetails } from './LiveEmployeeDetails';
import { LiveQrCard } from './LiveQrCard';
import { LiveReportsBackup } from './LiveReportsBackup';
import { LiveTodayDashboard } from './LiveTodayDashboard';
import {
  ManualCorrectionsLog,
  type DbAuditLogRow,
  type DbPunchAttemptRow,
  type ManualEntryPrefill,
} from './ManualCorrectionsLog';
import { SchedulesManager } from './SchedulesManager';
import { SettingsEditor, type FullSettingsRow } from './SettingsEditor';
import { SitesManager } from './SitesManager';

type LiveSection =
  | 'today'
  | 'employees'
  | 'employee-details'
  | 'sites'
  | 'reports'
  | 'accounts'
  | 'branch-qrs'
  | 'schedules'
  | 'deployments'
  | 'leaves'
  | 'corrections'
  | 'settings';

const NAV_ITEMS: Array<{
  id: LiveSection;
  label: string;
  icon: typeof LayoutDashboard;
  adminOnly?: boolean;
}> = [
  { id: 'today', label: 'Today / Past dates', icon: LayoutDashboard },
  { id: 'employees', label: 'Employees', icon: Users },
  { id: 'sites', label: 'Sites & GPS', icon: Building2 },
  { id: 'reports', label: 'Reports', icon: FileSpreadsheet },
  { id: 'accounts', label: 'Accounts & logins', icon: KeyRound, adminOnly: true },
  { id: 'branch-qrs', label: 'Branch QRs', icon: QrCode, adminOnly: true },
  { id: 'schedules', label: 'Schedules', icon: CalendarClock, adminOnly: true },
  { id: 'deployments', label: 'Deployments', icon: MapPinPlus, adminOnly: true },
  { id: 'leaves', label: 'Leaves & holidays', icon: CalendarOff, adminOnly: true },
  { id: 'corrections', label: 'Manual & audit log', icon: ClipboardEdit, adminOnly: true },
  { id: 'settings', label: 'Rules & settings', icon: Settings, adminOnly: true },
];

export function LiveAdminWorkspace() {
  const { profile, signOut } = useAuth();
  const { time } = useDubaiClock();
  const isAdmin = profile?.role === 'admin';

  const [section, setSection] = useState<LiveSection>('today');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [sites, setSites] = useState<SiteRecord[]>([]);
  const [employees, setEmployees] = useState<EmployeeRecord[]>([]);
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [schedules, setSchedules] = useState<ScheduleRecord[]>([]);
  const [deployments, setDeployments] = useState<DbDeploymentRow[]>([]);
  const [leaveTypes, setLeaveTypes] = useState<DbLeaveType[]>([]);
  const [leaves, setLeaves] = useState<DbLeaveRow[]>([]);
  const [holidays, setHolidays] = useState<DbHolidayRow[]>([]);
  const [attendance, setAttendance] = useState<DbAttendanceRow[]>([]);
  const [auditLogs, setAuditLogs] = useState<DbAuditLogRow[]>([]);
  const [punchAttempts, setPunchAttempts] = useState<DbPunchAttemptRow[]>([]);
  const [settingsRow, setSettingsRow] = useState<FullSettingsRow | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedEmployeeId, setSelectedEmployeeId] = useState<string | null>(null);
  const [manualPrefill, setManualPrefill] = useState<ManualEntryPrefill | null>(null);

  useEffect(() => {
    const item = NAV_ITEMS.find((n) => n.id === section);
    if (!isAdmin && item?.adminOnly) {
      setSection('today');
    }
  }, [isAdmin, section]);

  const loadAll = useCallback(async () => {
    if (!supabase) return;
    setLoadError(null);

    const [siteRes, empRes, schedRes, depRes, leaveTypeRes, leaveRes, holRes, attRes] =
      await Promise.all([
        supabase
          .from('sites')
          .select(
            'id, slug, name, latitude, longitude, radius_meters, overtime_enabled, is_manual_allowed, is_active'
          )
          .order('name'),
        supabase
          .from('employees')
          .select(
            'id, username, full_name, primary_site_id, is_reliever, is_active, user_id, notes'
          )
          .order('full_name'),
        supabase
          .from('schedules')
          .select('id, employee_id, weekday, site_id, shift_start, shift_end, is_off')
          .order('weekday'),
        supabase
          .from('deployments')
          .select('id, employee_id, site_id, from_date, to_date, shift_start, shift_end, note, updated_at')
          .order('from_date', { ascending: false })
          .limit(200),
        supabase.from('leave_types').select('id, code, name, is_paid').order('name'),
        supabase
          .from('leaves')
          .select('id, employee_id, leave_type_id, from_date, to_date, note')
          .order('from_date', { ascending: false })
          .limit(200),
        supabase
          .from('holidays')
          .select('id, holiday_date, name, site_id')
          .order('holiday_date', { ascending: false })
          .limit(200),
        supabase
          .from('attendance')
          .select(
            'id, employee_id, shift_date, site_id, schedule_source, scheduled_start, scheduled_end, punch_in_at, punch_out_at, worked_minutes, regular_minutes, overtime_minutes, is_late, is_early_departure, is_half_day, is_missing_punch_out, is_manual, manual_reason, status'
          )
          .order('shift_date', { ascending: false })
          .limit(1000),
      ]);

    let firstErr =
      siteRes.error ??
      empRes.error ??
      schedRes.error ??
      depRes.error ??
      leaveTypeRes.error ??
      leaveRes.error ??
      holRes.error ??
      attRes.error;

    if (isAdmin) {
      const [profRes, auditRes, attemptRes, setRes] = await Promise.all([
        supabase
          .from('profiles')
          .select(
            'id, username, full_name, role, employee_id, assigned_site_id, must_change_password, is_active'
          )
          .order('full_name'),
        supabase
          .from('audit_log')
          .select('id, actor_username, action, entity_table, reason, created_at')
          .order('created_at', { ascending: false })
          .limit(200),
        supabase
          .from('punch_attempts')
          .select('id, employee_id, site_id, outcome, reason, gps_accuracy_m, distance_m, created_at')
          .order('created_at', { ascending: false })
          .limit(150),
        supabase.from('settings').select('*').eq('id', 1).maybeSingle(),
      ]);

      firstErr =
        firstErr ??
        profRes.error ??
        auditRes.error ??
        attemptRes.error ??
        setRes.error;

      if (profRes.data) {
        setProfiles(
          profRes.data.map((p) => ({
            id: p.id,
            username: p.username,
            fullName: p.full_name,
            role: p.role as UserRole,
            employeeId: p.employee_id,
            assignedSiteId: p.assigned_site_id,
            mustChangePassword: p.must_change_password,
            isActive: p.is_active,
          }))
        );
      }
      if (auditRes.data) setAuditLogs(auditRes.data as DbAuditLogRow[]);
      if (attemptRes.data) setPunchAttempts(attemptRes.data as DbPunchAttemptRow[]);
      if (setRes.data) setSettingsRow(setRes.data as FullSettingsRow);
    }

    if (firstErr) {
      setLoadError(firstErr.message);
    }

    if (siteRes.data) {
      setSites(
        siteRes.data.map((s) => ({
          id: s.id,
          slug: s.slug,
          name: s.name,
          latitude: s.latitude,
          longitude: s.longitude,
          radiusMeters: s.radius_meters,
          overtimeEnabled: s.overtime_enabled,
          isManualAllowed: s.is_manual_allowed,
          isActive: s.is_active,
        }))
      );
    }

    if (empRes.data) {
      setEmployees(
        empRes.data.map((e) => ({
          id: e.id,
          username: e.username,
          fullName: e.full_name,
          primarySiteId: e.primary_site_id,
          isReliever: e.is_reliever,
          isActive: e.is_active,
          userId: e.user_id,
          notes: e.notes,
        }))
      );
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

    if (depRes.data) setDeployments(depRes.data as DbDeploymentRow[]);
    if (leaveTypeRes.data) setLeaveTypes(leaveTypeRes.data as DbLeaveType[]);
    if (leaveRes.data) setLeaves(leaveRes.data as DbLeaveRow[]);
    if (holRes.data) setHolidays(holRes.data as DbHolidayRow[]);
    if (attRes.data) setAttendance(attRes.data as DbAttendanceRow[]);

    setLoading(false);
  }, [isAdmin]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const siteById = useMemo(() => {
    const map: Record<string, SiteRecord> = {};
    for (const s of sites) map[s.id] = s;
    return map;
  }, [sites]);

  const filteredEmployees = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return employees;
    return employees.filter(
      (e) =>
        e.fullName.toLowerCase().includes(q) ||
        e.username.toLowerCase().includes(q) ||
        (siteById[e.primarySiteId]?.name.toLowerCase().includes(q) ?? false)
    );
  }, [employees, searchQuery, siteById]);

  const selectedEmployee =
    employees.find((e) => e.id === selectedEmployeeId) ?? employees[0] ?? null;

  const handleNavClick = (id: LiveSection) => {
    setSection(id);
    setMobileMenuOpen(false);
    if (id !== 'corrections') {
      setManualPrefill(null);
    }
  };

  const handleOpenEmployeeDetails = (employeeId: string) => {
    setSelectedEmployeeId(employeeId);
    setSection('employee-details');
    setMobileMenuOpen(false);
  };

  const handleOpenManualEntry = (prefill: ManualEntryPrefill) => {
    setManualPrefill(prefill);
    setSection('corrections');
    setMobileMenuOpen(false);
  };

  const renderSidebar = () => (
    <div className="flex h-full flex-col bg-white border-r border-zinc-200/90">
      <div className="px-5 py-5 border-b border-zinc-100">
        <img
          src={COMPANY_LOGO_PATH}
          alt="Omnypark Management Services LLC"
          className="logo-crisp h-11 w-full object-contain block"
        />
        <p className="mt-2.5 text-center text-[11px] font-medium text-zinc-500">
          {isAdmin ? 'Admin console' : 'HR read-only portal'}
        </p>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-0.5">
        {NAV_ITEMS.filter((item) => !item.adminOnly || isAdmin).map((item) => {
          const Icon = item.icon;
          const label =
            item.id === 'sites' ? (isAdmin ? 'Sites & GPS' : 'Sites') : item.label;
          const active =
            section === item.id ||
            (item.id === 'employees' && section === 'employee-details');
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleNavClick(item.id)}
              className={`flex min-h-[38px] w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-[13px] transition-colors duration-150 cursor-pointer ${
                active
                  ? 'bg-zinc-950 text-white font-semibold'
                  : 'text-zinc-600 font-medium hover:bg-zinc-100/80 hover:text-zinc-950'
              }`}
            >
              <Icon
                className={`h-4 w-4 shrink-0 ${active ? 'text-emerald-400' : 'text-zinc-400'}`}
                aria-hidden="true"
              />
              <span className="truncate">{label}</span>
            </button>
          );
        })}
      </nav>

      <div className="p-4 border-t border-zinc-100 space-y-3">
        <div className="px-1">
          <p className="text-xs font-bold text-zinc-950 truncate">{profile?.fullName}</p>
          <p className="text-[11px] text-zinc-500 font-mono truncate">
            {profile?.username} · {profile ? ROLE_LABELS[profile.role] : ''}
          </p>
        </div>
        <button
          type="button"
          onClick={() => void signOut()}
          className="ui-btn-secondary w-full min-h-[36px]"
        >
          <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Sign out</span>
        </button>
      </div>
    </div>
  );

  const currentSectionLabel =
    section === 'sites'
      ? isAdmin
        ? 'Sites & GPS'
        : 'Sites'
      : NAV_ITEMS.find((n) => n.id === section)?.label ?? 'Employee details';

  return (
    <div className="min-h-screen bg-[#f7f7f5] flex">
      <aside className="hidden lg:block w-64 shrink-0 sticky top-0 h-screen">
        {renderSidebar()}
      </aside>

      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-zinc-950/40 backdrop-enter"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-68 max-w-[82vw] bg-white border-r border-zinc-200">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              aria-label="Close navigation menu"
              className="absolute right-2 top-3 z-20 flex h-9 w-9 items-center justify-center rounded-lg text-zinc-500 hover:bg-zinc-100 cursor-pointer"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
            {renderSidebar()}
          </aside>
        </div>
      )}

      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-4 border-b border-zinc-200/90 bg-white/95 backdrop-blur-sm px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden flex h-10 w-10 items-center justify-center rounded-lg border border-zinc-200 text-zinc-700 hover:bg-zinc-50 cursor-pointer"
            >
              <Menu className="h-4 w-4" aria-hidden="true" />
            </button>
            <div className="flex items-center gap-2 min-w-0 text-sm">
              <span className="hidden sm:inline text-zinc-400 font-medium whitespace-nowrap">
                Omnypark
              </span>
              <span className="hidden sm:inline text-zinc-300" aria-hidden="true">
                /
              </span>
              <h1 className="text-[15px] font-bold text-zinc-950 truncate">
                {currentSectionLabel}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <PWAInstallButton />
            {isAdmin && section !== 'corrections' && (
              <button
                type="button"
                onClick={() => {
                  setManualPrefill(null);
                  setSection('corrections');
                }}
                className="hidden sm:inline-flex ui-btn-primary min-h-[36px] px-3 py-1.5 whitespace-nowrap shrink-0"
              >
                <ClipboardEdit className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Manual entry</span>
              </button>
            )}
            <span className="hidden md:inline num-strong text-xs text-zinc-800 whitespace-nowrap shrink-0 pl-1">
              {time}
              <span className="font-sans text-zinc-400 font-medium"> · Asia/Dubai</span>
            </span>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-6xl w-full mx-auto">
          {loading ? (
            <div className="space-y-6 panel-enter">
              <div className="h-14 w-64 rounded-lg bg-zinc-200/60 animate-pulse" />
              <div className="h-28 w-full rounded-xl border border-zinc-200/80 bg-white" />
              <div className="h-64 w-full rounded-xl border border-zinc-200/80 bg-white flex items-center justify-center gap-2.5 text-zinc-500">
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                <span className="text-sm">Loading Omnypark records…</span>
              </div>
            </div>
          ) : (
            <div key={section} className="space-y-6 panel-enter">
              {loadError && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-800">
                  {loadError}
                </div>
              )}

              {section === 'today' && (
                <LiveTodayDashboard
                  sites={sites}
                  employees={employees}
                  schedules={schedules}
                  deployments={deployments}
                  leaves={leaves}
                  leaveTypes={leaveTypes}
                  holidays={holidays}
                  attendance={attendance}
                  isAdmin={isAdmin}
                  onOpenEmployeeDetails={handleOpenEmployeeDetails}
                  onOpenManualEntry={handleOpenManualEntry}
                />
              )}

              {section === 'employees' && (
                <div className="space-y-6">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                    <div>
                      <h2 className="text-2xl font-bold tracking-[-0.025em] text-zinc-950">
                        Employees{' '}
                        <span className="num-kpi text-xl text-zinc-400">
                          {employees.length}
                        </span>
                      </h2>
                      <p className="mt-1 text-sm text-zinc-500">
                        Select any employee to open their full monthly attendance record.
                      </p>
                    </div>
                    <div className="relative">
                      <Search
                        className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400"
                        aria-hidden="true"
                      />
                      <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Search employees…"
                        className="ui-input w-full sm:w-64 pl-9"
                      />
                    </div>
                  </div>

                  <div className="ui-panel">
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-sm">
                        <thead className="ui-table-head">
                          <tr>
                            <th className="py-3 px-6">Name</th>
                            <th className="py-3 px-4">Username</th>
                            <th className="py-3 px-4">Primary site</th>
                            {isAdmin && <th className="py-3 px-4">Login status</th>}
                            <th className="py-3 px-6 text-right">Details</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-zinc-100">
                          {filteredEmployees.map((emp) => (
                            <tr
                              key={emp.id}
                              onClick={() => handleOpenEmployeeDetails(emp.id)}
                              className="hover:bg-[#fafaf9] transition-colors cursor-pointer"
                            >
                              <td className="py-3.5 px-6 font-semibold text-zinc-950">
                                {emp.fullName}
                              </td>
                              <td className="py-3.5 px-4 font-mono text-xs text-zinc-500">
                                {emp.username}
                              </td>
                              <td className="py-3.5 px-4">
                                <SiteBadge site={siteById[emp.primarySiteId]} compact />
                              </td>
                              {isAdmin && (
                                <td className="py-3.5 px-4 text-xs font-semibold">
                                  {emp.userId ? (
                                    <span className="text-emerald-700">Account active</span>
                                  ) : (
                                    <span className="text-zinc-400">No login yet</span>
                                  )}
                                </td>
                              )}
                              <td className="py-3.5 px-6 text-right">
                                <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                                  View
                                  <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                                </span>
                              </td>
                            </tr>
                          ))}
                          {filteredEmployees.length === 0 && (
                            <tr>
                              <td
                                colSpan={isAdmin ? 5 : 4}
                                className="py-12 px-6 text-center text-sm text-zinc-500"
                              >
                                No employees match &ldquo;{searchQuery}&rdquo;.
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )}

              {section === 'employee-details' && selectedEmployee && (
                <LiveEmployeeDetails
                  employee={selectedEmployee}
                  employees={employees}
                  sites={sites}
                  schedules={schedules}
                  deployments={deployments}
                  leaves={leaves}
                  leaveTypes={leaveTypes}
                  holidays={holidays}
                  attendance={attendance}
                  isAdmin={isAdmin}
                  onSelectEmployee={(id) => setSelectedEmployeeId(id)}
                  onBack={() => setSection('employees')}
                  onOpenManualEntry={isAdmin ? handleOpenManualEntry : undefined}
                />
              )}

              {section === 'accounts' && isAdmin && (
                <AccountsManager
                  profiles={profiles}
                  employees={employees}
                  sites={sites}
                  isAdmin={isAdmin}
                  onRefresh={loadAll}
                />
              )}

              {section === 'branch-qrs' && isAdmin && (
                <div className="space-y-6">
                  <div>
                    <h2 className="text-2xl font-bold tracking-[-0.025em] text-zinc-950">
                      Live Branch QR codes
                    </h2>
                    <p className="mt-1 text-sm text-zinc-500">
                      Each site rotates its own signed QR code every 30 seconds. Dedicated
                      branch screens stay locked to their assigned site.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-stretch">
                    {sortSitesByDisplayOrder(sites.filter((s) => s.isActive)).map((site) => {
                      const color = getSiteColor(site);
                      return (
                        <div key={site.id} className="space-y-2 h-full flex flex-col">
                          <div
                            className={`h-[3px] w-full rounded-full ${color.bar}`}
                            aria-hidden="true"
                          />
                          <LiveQrCard
                            siteId={site.id}
                            siteName={site.name}
                            compact
                          />
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {section === 'sites' && (
                <SitesManager
                  sites={sites}
                  employees={employees}
                  schedules={schedules}
                  deployments={deployments}
                  leaves={leaves}
                  leaveTypes={leaveTypes}
                  holidays={holidays}
                  attendance={attendance}
                  isAdmin={isAdmin}
                  onOpenEmployeeDetails={handleOpenEmployeeDetails}
                  onRefresh={loadAll}
                />
              )}

              {section === 'reports' && (
                <LiveReportsBackup
                  sites={sites}
                  employees={employees}
                  schedules={schedules}
                  deployments={deployments}
                  leaves={leaves}
                  leaveTypes={leaveTypes}
                  holidays={holidays}
                  isAdmin={isAdmin}
                />
              )}

              {section === 'schedules' && isAdmin && (
                <SchedulesManager
                  employees={employees}
                  sites={sites}
                  schedules={schedules}
                  isAdmin={isAdmin}
                  onRefresh={loadAll}
                />
              )}

              {section === 'deployments' && isAdmin && (
                <DeploymentsManager
                  employees={employees}
                  sites={sites}
                  deployments={deployments}
                  isAdmin={isAdmin}
                  onRefresh={loadAll}
                />
              )}

              {section === 'leaves' && isAdmin && (
                <LeavesHolidaysManager
                  employees={employees}
                  sites={sites}
                  leaveTypes={leaveTypes}
                  leaves={leaves}
                  holidays={holidays}
                  isAdmin={isAdmin}
                  onRefresh={loadAll}
                />
              )}

              {section === 'corrections' && isAdmin && (
                <ManualCorrectionsLog
                  employees={employees}
                  sites={sites}
                  auditLogs={auditLogs}
                  punchAttempts={punchAttempts}
                  isAdmin={isAdmin}
                  prefill={manualPrefill}
                  onRefresh={loadAll}
                />
              )}

              {section === 'settings' && isAdmin && settingsRow && (
                <SettingsEditor
                  settings={settingsRow}
                  isAdmin={isAdmin}
                  onRefresh={loadAll}
                />
              )}
            </div>
          )}
        </main>

        <footer className="border-t border-zinc-200/80 px-4 sm:px-6 lg:px-8 py-4 text-[11px] text-zinc-500">
          <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-1">
            <span>{LEGAL_COPYRIGHT_SHORT}</span>
            <span className="text-center sm:text-right">{LEGAL_TRADEMARK_NOTICE}</span>
          </div>
        </footer>
      </div>
    </div>
  );
}
