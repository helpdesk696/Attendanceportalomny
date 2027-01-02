import { useMemo, useState } from 'react';
import { Building2, Calendar, ChevronRight, ClipboardEdit, List } from 'lucide-react';
import {
  STATUS_LABELS,
  addDays,
  formatDubaiTime,
  formatMinutes,
  resolveEmployeeDay,
  type ComputedDayRow,
  type DbAttendanceRow,
  type DbDeploymentRow,
  type DbHolidayRow,
  type DbLeaveRow,
  type DbLeaveTypeRef,
} from '../../lib/attendanceCalc';
import {
  getSiteColor,
  getSiteOrderRank,
  sortSitesByDisplayOrder,
} from '../../lib/siteColors';
import { formatDubaiDateKey } from '../../lib/time';
import type { EmployeeRecord, ScheduleRecord, SiteRecord } from '../../types/attendance';
import { SiteBadge } from '../common/SiteBadge';

type QuickFilter =
  | 'all'
  | 'active'
  | 'late'
  | 'overtime'
  | 'absent'
  | 'sick'
  | 'annual'
  | 'other_leave';
type ViewMode = 'table' | 'by-site';

interface LiveTodayDashboardProps {
  sites: SiteRecord[];
  employees: EmployeeRecord[];
  schedules: ScheduleRecord[];
  deployments: DbDeploymentRow[];
  leaves: DbLeaveRow[];
  leaveTypes: DbLeaveTypeRef[];
  holidays: DbHolidayRow[];
  attendance: DbAttendanceRow[];
  isAdmin: boolean;
  onOpenEmployeeDetails: (employeeId: string) => void;
  onOpenManualEntry: (prefill: {
    employeeId: string;
    siteId: string;
    dateKey: string;
    punchInAt?: string | null;
    punchOutAt?: string | null;
    status?: string;
    reason?: string | null;
  }) => void;
}

function isRowActive(row: ComputedDayRow): boolean {
  return Boolean(row.punchInAt && !row.punchOutAt);
}

function statusSoftBadgeClass(status: ComputedDayRow['status'], isActiveNow = false): string {
  if (isActiveNow) {
    return 'bg-emerald-50 text-emerald-800 border-emerald-200/90';
  }
  switch (status) {
    case 'present':
      return 'bg-emerald-50 text-emerald-800 border-emerald-200/90';
    case 'late':
    case 'half_day':
      return 'bg-amber-50 text-amber-800 border-amber-200/90';
    case 'absent':
    case 'missing_punch_out':
      return 'bg-rose-50 text-rose-800 border-rose-200/90';
    case 'leave':
      return 'bg-sky-50 text-sky-800 border-sky-200/90';
    case 'holiday':
      return 'bg-indigo-50 text-indigo-800 border-indigo-200/90';
    case 'off':
    case 'not_yet_due':
    default:
      return 'bg-slate-100 text-slate-700 border-slate-200/90';
  }
}

export function LiveTodayDashboard({
  sites,
  employees,
  schedules,
  deployments,
  leaves,
  leaveTypes,
  holidays,
  attendance,
  isAdmin,
  onOpenEmployeeDetails,
  onOpenManualEntry,
}: LiveTodayDashboardProps) {
  const todayKey = formatDubaiDateKey();
  const [selectedDate, setSelectedDate] = useState(todayKey);
  const [siteFilter, setSiteFilter] = useState('all');
  const [quickFilter, setQuickFilter] = useState<QuickFilter>('all');
  const [viewMode, setViewMode] = useState<ViewMode>('by-site');

  const siteById = useMemo(() => {
    const map: Record<string, SiteRecord> = {};
    for (const s of sites) map[s.id] = s;
    return map;
  }, [sites]);

  const allOrderedSites = useMemo(
    () => sortSitesByDisplayOrder(sites),
    [sites]
  );

  const allResolvedRows = useMemo(() => {
    return employees
      .filter((e) => e.isActive)
      .map((emp) =>
        resolveEmployeeDay({
          employee: emp,
          dateKey: selectedDate,
          todayKey,
          sites: siteById,
          schedules,
          deployments,
          leaves,
          leaveTypes,
          holidays,
          attendance,
        })
      );
  }, [
    attendance,
    deployments,
    employees,
    holidays,
    leaves,
    leaveTypes,
    schedules,
    selectedDate,
    siteById,
    todayKey,
  ]);

  const baseRows = useMemo(() => {
    return allResolvedRows.filter(
      (r) => siteFilter === 'all' || r.siteId === siteFilter
    );
  }, [allResolvedRows, siteFilter]);

  const activeNowCount = baseRows.filter(isRowActive).length;
  const presentCount = baseRows.filter((r) =>
    ['present', 'late', 'half_day'].includes(r.status)
  ).length;
  const lateCount = baseRows.filter((r) => r.isLate).length;
  const overtimeCount = baseRows.filter((r) => r.overtimeMinutes > 0).length;
  const totalOvertimeMin = baseRows.reduce((sum, r) => sum + r.overtimeMinutes, 0);
  const absentOrMissing = baseRows.filter((r) =>
    ['absent', 'missing_punch_out'].includes(r.status)
  ).length;
  const sickLeaveCount = baseRows.filter(
    (r) => r.status === 'leave' && r.leaveTypeCode === 'sick'
  ).length;
  const annualLeaveCount = baseRows.filter(
    (r) => r.status === 'leave' && r.leaveTypeCode === 'annual'
  ).length;
  const otherLeaveOrHoliday = baseRows.filter(
    (r) =>
      r.status === 'holiday' ||
      (r.status === 'leave' &&
        r.leaveTypeCode !== 'sick' &&
        r.leaveTypeCode !== 'annual')
  ).length;

  const filteredRows = useMemo(() => {
    switch (quickFilter) {
      case 'active':
        return baseRows.filter(
          (r) => isRowActive(r) || ['present', 'late', 'half_day'].includes(r.status)
        );
      case 'late':
        return baseRows.filter((r) => r.isLate);
      case 'overtime':
        return baseRows.filter((r) => r.overtimeMinutes > 0);
      case 'absent':
        return baseRows.filter((r) =>
          ['absent', 'missing_punch_out'].includes(r.status)
        );
      case 'sick':
        return baseRows.filter(
          (r) => r.status === 'leave' && r.leaveTypeCode === 'sick'
        );
      case 'annual':
        return baseRows.filter(
          (r) => r.status === 'leave' && r.leaveTypeCode === 'annual'
        );
      case 'other_leave':
        return baseRows.filter(
          (r) =>
            r.status === 'holiday' ||
            (r.status === 'leave' &&
              r.leaveTypeCode !== 'sick' &&
              r.leaveTypeCode !== 'annual')
        );
      default:
        return baseRows;
    }
  }, [baseRows, quickFilter]);

  const groupedBySite = useMemo(() => {
    const groups = new Map<
      string,
      { key: string; name: string; rows: ComputedDayRow[] }
    >();

    // Always include every active site (or the selected site) even on weekly off,
    // public holidays, or when a filter leaves zero matching staff.
    const visibleSites =
      siteFilter === 'all'
        ? allOrderedSites.filter((s) => s.isActive)
        : allOrderedSites.filter((s) => s.id === siteFilter);

    for (const s of visibleSites) {
      groups.set(s.id, { key: s.id, name: s.name, rows: [] });
    }

    for (const row of filteredRows) {
      const key = row.siteId ?? '__off__';
      const name = row.siteId ? siteById[row.siteId]?.name ?? row.siteName : 'Weekly off';
      const existing = groups.get(key);
      if (existing) {
        existing.rows.push(row);
      } else {
        groups.set(key, { key, name, rows: [row] });
      }
    }

    return Array.from(groups.values()).sort((a, b) => {
      if (a.key === '__off__') return 1;
      if (b.key === '__off__') return -1;
      const rankDiff =
        getSiteOrderRank(siteById[a.key] ?? a.name) -
        getSiteOrderRank(siteById[b.key] ?? b.name);
      if (rankDiff !== 0) return rankDiff;
      return a.name.localeCompare(b.name);
    });
  }, [allOrderedSites, filteredRows, siteById, siteFilter]);

  const filterChips: Array<{ id: QuickFilter; label: string; count: number }> = [
    { id: 'all', label: 'All staff', count: baseRows.length },
    {
      id: 'active',
      label: selectedDate === todayKey ? 'Active / Present' : 'Worked',
      count: presentCount,
    },
    { id: 'late', label: 'Late', count: lateCount },
    { id: 'overtime', label: 'Overtime', count: overtimeCount },
    { id: 'absent', label: 'Absent / Missing out', count: absentOrMissing },
    { id: 'sick', label: 'Sick leave', count: sickLeaveCount },
    { id: 'annual', label: 'Annual leave', count: annualLeaveCount },
    { id: 'other_leave', label: 'Other / Holiday', count: otherLeaveOrHoliday },
  ];

  const isToday = selectedDate === todayKey;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h2 className="text-2xl sm:text-[26px] font-bold tracking-[-0.025em] text-zinc-950">
            {isToday ? 'Live attendance' : 'Attendance history'}
          </h2>
          <p className="mt-1 text-sm text-zinc-500">
            <span className="num-strong text-xs text-zinc-900">
              {selectedDate}
            </span>{' '}
            · Asia/Dubai — active, late, overtime, absent, and leave status across all sites.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="ui-segmented">
            <button
              type="button"
              onClick={() => setSelectedDate(todayKey)}
              className={`ui-segmented-btn ${
                isToday ? 'ui-segmented-active' : 'ui-segmented-idle'
              }`}
            >
              Today
            </button>
            <button
              type="button"
              onClick={() => setSelectedDate(addDays(todayKey, -1))}
              className={`ui-segmented-btn ${
                selectedDate === addDays(todayKey, -1)
                  ? 'ui-segmented-active'
                  : 'ui-segmented-idle'
              }`}
            >
              Yesterday
            </button>
          </div>
          <div className="relative flex items-center">
            <Calendar
              className="pointer-events-none absolute left-3 h-3.5 w-3.5 text-zinc-400"
              aria-hidden="true"
            />
            <input
              type="date"
              aria-label="Select date"
              max={todayKey}
              value={selectedDate}
              onChange={(e) => {
                if (e.target.value) setSelectedDate(e.target.value);
              }}
              className="ui-input-sm pl-9 pr-3 num-strong text-xs text-zinc-900"
            />
          </div>
          <select
            aria-label="Filter by site"
            value={siteFilter}
            onChange={(e) => setSiteFilter(e.target.value)}
            className="ui-input-sm font-semibold text-zinc-700"
          >
            <option value="all">All sites</option>
            {sortSitesByDisplayOrder(sites).map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Fused hairline-divided KPI ledger strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 rounded-xl border border-zinc-200/90 bg-white overflow-hidden divide-x divide-y lg:divide-y-0 divide-zinc-200/80">
        {[
          {
            id: 'active' as QuickFilter,
            label: isToday ? 'Active / Present' : 'Present / Worked',
            value: String(presentCount),
            note: isToday ? `${activeNowCount} punched in now` : 'Completed shifts',
          },
          {
            id: 'late' as QuickFilter,
            label: 'Late arrivals',
            value: String(lateCount),
            note: 'Beyond 10m grace',
          },
          {
            id: 'overtime' as QuickFilter,
            label: 'Overtime staff',
            value: String(overtimeCount),
            note:
              totalOvertimeMin > 0
                ? `${formatMinutes(totalOvertimeMin)} total OT`
                : 'Souq Extra DIP only',
          },
          {
            id: 'absent' as QuickFilter,
            label: 'Absent / Leave',
            value: `${absentOrMissing} / ${sickLeaveCount + annualLeaveCount + otherLeaveOrHoliday}`,
            note: `${sickLeaveCount} sick · ${annualLeaveCount} annual`,
          },
        ].map((card) => {
          const active = quickFilter === card.id;
          return (
            <button
              key={card.label}
              type="button"
              onClick={() =>
                setQuickFilter((prev) => (prev === card.id ? 'all' : card.id))
              }
              className={`flex flex-col items-center justify-center text-center px-5 py-5 transition-colors duration-150 cursor-pointer ${
                active
                  ? 'bg-zinc-950 text-white'
                  : 'bg-white hover:bg-[#fafaf9] text-zinc-950'
              }`}
            >
              <p
                className={`text-xs font-medium ${
                  active ? 'text-emerald-400' : 'text-zinc-500'
                }`}
              >
                {card.label}
              </p>
              <p
                className={`mt-2.5 num-kpi text-[32px] sm:text-[36px] ${
                  active ? 'text-white' : 'text-zinc-950'
                }`}
              >
                {card.value}
              </p>
              <p
                className={`mt-1.5 text-[11px] tabular-nums ${
                  active ? 'text-zinc-400' : 'text-zinc-500'
                }`}
              >
                {card.note}
              </p>
            </button>
          );
        })}
      </div>

      {/* Filter & view switch toolbar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-zinc-200/80 pb-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {filterChips.map((chip) => {
            const active = quickFilter === chip.id;
            return (
              <button
                key={chip.id}
                type="button"
                onClick={() => setQuickFilter(chip.id)}
                className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors duration-150 cursor-pointer ${
                  active
                    ? 'bg-zinc-950 text-white'
                    : 'text-zinc-600 hover:bg-zinc-200/60 hover:text-zinc-950'
                }`}
              >
                {chip.label}
                <span
                  className={`ml-1.5 num-strong ${
                    active ? 'text-emerald-300' : 'text-zinc-500'
                  }`}
                >
                  {chip.count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="ui-segmented w-fit shrink-0">
          <button
            type="button"
            onClick={() => setViewMode('by-site')}
            className={`ui-segmented-btn ${
              viewMode === 'by-site' ? 'ui-segmented-active' : 'ui-segmented-idle'
            }`}
          >
            <Building2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>By site</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode('table')}
            className={`ui-segmented-btn ${
              viewMode === 'table' ? 'ui-segmented-active' : 'ui-segmented-idle'
            }`}
          >
            <List className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Table</span>
          </button>
        </div>
      </div>

      {/* Grouped by site two-column grid */}
      {viewMode === 'by-site' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-stretch">
          {groupedBySite.map((group) => {
            const siteActive = group.rows.filter(isRowActive).length;
            const siteLate = group.rows.filter((r) => r.isLate).length;
            const siteOtMin = group.rows.reduce((s, r) => s + r.overtimeMinutes, 0);
            const sitePresent = group.rows.filter((r) =>
              ['present', 'late', 'half_day'].includes(r.status)
            ).length;
            const siteAbsent = group.rows.filter((r) =>
              ['absent', 'missing_punch_out'].includes(r.status)
            ).length;
            const siteSick = group.rows.filter(
              (r) => r.status === 'leave' && r.leaveTypeCode === 'sick'
            ).length;
            const siteAnnual = group.rows.filter(
              (r) => r.status === 'leave' && r.leaveTypeCode === 'annual'
            ).length;
            const siteHoliday = group.rows.filter((r) => r.status === 'holiday').length;
            const offForSiteCount =
              group.key === '__off__'
                ? 0
                : allResolvedRows.filter(
                    (r) =>
                      r.status === 'off' && r.employee.primarySiteId === group.key
                  ).length;

            const siteColor =
              group.key === '__off__'
                ? getSiteColor(null)
                : getSiteColor(siteById[group.key] ?? group.name);

            return (
              <section key={group.key} className="ui-panel flex flex-col h-full">
                <div className={`h-[3px] w-full shrink-0 ${siteColor.bar}`} aria-hidden="true" />
                <div
                  className={`flex flex-col items-center justify-center text-center gap-2.5 px-5 py-4 border-b border-zinc-200/80 ${siteColor.rowTint}`}
                >
                  <div className="inline-flex flex-wrap items-center justify-center gap-2.5">
                    {group.key !== '__off__' && (
                      <span
                        aria-hidden="true"
                        className={`h-2.5 w-2.5 rounded-full shrink-0 ${siteColor.dot}`}
                      />
                    )}
                    <h3 className="text-lg sm:text-[19px] font-bold tracking-[-0.02em] text-zinc-950">
                      {group.name}
                    </h3>
                    <span
                      className={`inline-flex items-center justify-center rounded-full border min-w-[34px] h-[28px] px-3 num-strong text-sm leading-none ${siteColor.softBg} ${siteColor.softText} ${siteColor.softBorder}`}
                      title={`${group.rows.length} staff`}
                    >
                      {group.rows.length}
                    </span>
                  </div>
                  {group.key !== '__off__' && (
                    <div className="flex flex-wrap items-center justify-center gap-1.5 text-xs num-strong">
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200/90 bg-emerald-50 px-2.5 py-0.5 text-emerald-800">
                        <span
                          aria-hidden="true"
                          className={`h-1.5 w-1.5 rounded-full ${
                            (isToday ? siteActive : sitePresent) > 0
                              ? 'bg-emerald-500'
                              : 'bg-emerald-400/70'
                          }`}
                        />
                        {isToday ? `${siteActive} active` : `${sitePresent} worked`}
                      </span>
                      {siteLate > 0 && (
                        <span className="inline-flex items-center rounded-full border border-amber-200/90 bg-amber-50 px-2.5 py-0.5 text-amber-800">
                          {siteLate} late
                        </span>
                      )}
                      {siteAbsent > 0 && (
                        <span className="inline-flex items-center rounded-full border border-rose-200/90 bg-rose-50 px-2.5 py-0.5 text-rose-800">
                          {siteAbsent} absent
                        </span>
                      )}
                      {siteSick > 0 && (
                        <span className="inline-flex items-center rounded-full border border-sky-200/90 bg-sky-50 px-2.5 py-0.5 text-sky-800">
                          {siteSick} sick
                        </span>
                      )}
                      {siteAnnual > 0 && (
                        <span className="inline-flex items-center rounded-full border border-sky-200/90 bg-sky-50 px-2.5 py-0.5 text-sky-800">
                          {siteAnnual} annual
                        </span>
                      )}
                      {siteHoliday > 0 && (
                        <span className="inline-flex items-center rounded-full border border-indigo-200/90 bg-indigo-50 px-2.5 py-0.5 text-indigo-800">
                          {siteHoliday} holiday
                        </span>
                      )}
                      {siteOtMin > 0 && (
                        <span className="inline-flex items-center rounded-full border border-violet-200/90 bg-violet-50 px-2.5 py-0.5 text-violet-800">
                          OT {formatMinutes(siteOtMin)}
                        </span>
                      )}
                      {offForSiteCount > 0 && group.rows.length === 0 && (
                        <span className="inline-flex items-center rounded-full border border-slate-200/90 bg-slate-100 px-2.5 py-0.5 text-slate-700 font-medium">
                          {offForSiteCount} weekly off
                        </span>
                      )}
                    </div>
                  )}
                </div>

                <div className="divide-y divide-zinc-100 flex-1 flex flex-col">
                  {group.rows.length === 0 ? (
                    <div className="flex-1 flex flex-col items-center justify-center text-center px-5 py-8 text-xs text-zinc-500">
                      <p className="font-medium text-zinc-600">
                        {quickFilter !== 'all'
                          ? 'No employees match this filter.'
                          : offForSiteCount > 0
                            ? `Weekly off — ${offForSiteCount} assigned ${offForSiteCount === 1 ? 'employee is' : 'employees are'} off today.`
                            : 'No shifts scheduled for this date.'}
                      </p>
                    </div>
                  ) : (
                    group.rows.map((row) => {
                      const activeNow = isRowActive(row) && isToday;
                      return (
                        <div
                          key={row.employee.id}
                          className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 hover:bg-[#fafaf9] transition-colors"
                        >
                          <div className="min-w-0">
                            <button
                              type="button"
                              onClick={() => onOpenEmployeeDetails(row.employee.id)}
                              className="text-left group cursor-pointer"
                            >
                              <p className="text-sm font-semibold text-zinc-950 group-hover:text-emerald-700 transition-colors">
                                {row.employee.fullName}
                                {row.source === 'deployment' && (
                                  <span className="ml-2 inline-flex items-center rounded-full border border-emerald-200/80 bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-800">
                                    Deployed
                                  </span>
                                )}
                              </p>
                              <p className="font-mono text-[11px] text-zinc-500 tabular-nums mt-0.5">
                                {row.shiftLabel !== '—'
                                  ? row.shiftLabel
                                  : row.employee.username}
                                {row.punchInAt && ` · In ${formatDubaiTime(row.punchInAt)}`}
                                {row.punchOutAt
                                  ? ` / Out ${formatDubaiTime(row.punchOutAt)}`
                                  : activeNow
                                    ? ' · Active'
                                    : ''}
                              </p>
                            </button>
                          </div>

                          <div className="flex flex-wrap items-center gap-2 shrink-0 text-xs">
                            {row.workedMinutes > 0 && (
                              <span className="num-strong text-zinc-950">
                                {formatMinutes(row.workedMinutes)}
                              </span>
                            )}
                            {row.overtimeMinutes > 0 && (
                              <span className="inline-flex items-center rounded-full border border-violet-200/80 bg-violet-50 px-2 py-0.5 num-strong text-[11px] text-violet-800">
                                +{formatMinutes(row.overtimeMinutes)} OT
                              </span>
                            )}
                            <span
                              className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold whitespace-nowrap ${statusSoftBadgeClass(row.status, activeNow)}`}
                            >
                              {row.status === 'leave' && row.leaveTypeName
                                ? row.leaveTypeName
                                : STATUS_LABELS[row.status]}
                              {row.isManual ? ' · Manual' : ''}
                            </span>
                            {isAdmin && (
                              <button
                                type="button"
                                onClick={() =>
                                  onOpenManualEntry({
                                    employeeId: row.employee.id,
                                    siteId: row.siteId ?? row.employee.primarySiteId,
                                    dateKey: selectedDate,
                                    punchInAt: row.punchInAt,
                                    punchOutAt: row.punchOutAt,
                                    status: row.status,
                                    reason: row.manualReason,
                                  })
                                }
                                className="ui-btn-secondary min-h-[28px] px-2.5 py-1 text-[11px]"
                              >
                                Edit
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => onOpenEmployeeDetails(row.employee.id)}
                              aria-label={`Open history for ${row.employee.fullName}`}
                              className="inline-flex h-7 w-7 items-center justify-center rounded-md text-zinc-400 hover:bg-zinc-100 hover:text-zinc-950 transition-colors cursor-pointer"
                            >
                              <ChevronRight className="h-4 w-4" aria-hidden="true" />
                            </button>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </section>
            );
          })}

          {groupedBySite.length === 0 && (
            <div className="md:col-span-2 ui-panel py-12 px-6 text-center text-sm text-zinc-500">
              No sites configured yet.
            </div>
          )}
        </div>
      ) : (
        /* Table view */
        <div className="ui-panel">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="ui-table-head">
                <tr>
                  <th className="py-3 px-6">Employee</th>
                  <th className="py-3 px-4">Site &amp; shift</th>
                  <th className="py-3 px-4 text-center">In / Out</th>
                  <th className="py-3 px-4 text-center">Worked / OT</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-6 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {filteredRows.map((row) => (
                  <tr key={row.employee.id} className="hover:bg-[#fafaf9] transition-colors">
                    <td className="py-3 px-6">
                      <button
                        type="button"
                        onClick={() => onOpenEmployeeDetails(row.employee.id)}
                        className="text-left cursor-pointer group"
                      >
                        <p className="font-semibold text-zinc-950 group-hover:text-emerald-700 transition-colors">
                          {row.employee.fullName}
                        </p>
                        <p className="font-mono text-[11px] text-zinc-500">
                          {row.employee.username}
                        </p>
                      </button>
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <SiteBadge
                          site={row.siteId ? siteById[row.siteId] : null}
                          name={row.siteName}
                          compact
                        />
                        {row.source === 'deployment' && (
                          <span className="inline-flex items-center rounded-full border border-emerald-200/80 bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-800">
                            Deployed
                          </span>
                        )}
                      </div>
                      <p className="num-strong text-[11px] text-zinc-500 mt-1">
                        {row.shiftLabel}
                      </p>
                    </td>
                    <td className="py-3 px-4 text-center num-strong text-xs text-zinc-900 whitespace-nowrap">
                      {formatDubaiTime(row.punchInAt)} / {formatDubaiTime(row.punchOutAt)}
                      {isRowActive(row) && isToday && (
                        <span className="mt-0.5 inline-flex items-center rounded-full border border-emerald-200/80 bg-emerald-50 px-2 py-0.5 text-[10px] font-sans font-semibold text-emerald-800">
                          Active now
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-center num-strong text-xs text-zinc-950 whitespace-nowrap">
                      {row.workedMinutes > 0 ? formatMinutes(row.workedMinutes) : '—'}
                      {row.overtimeMinutes > 0 && (
                        <span className="block text-[11px] text-violet-700">
                          +{formatMinutes(row.overtimeMinutes)} OT
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-xs">
                      <span
                        className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold whitespace-nowrap ${statusSoftBadgeClass(row.status, isRowActive(row) && isToday)}`}
                      >
                        {row.status === 'leave' && row.leaveTypeName
                          ? row.leaveTypeName
                          : STATUS_LABELS[row.status]}
                        {row.isManual ? ' · Manual' : ''}
                      </span>
                      {row.note && (
                        <p className="mt-1 text-[11px] text-zinc-500 truncate max-w-[180px]">
                          {row.note}
                        </p>
                      )}
                    </td>
                    <td className="py-3 px-6 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        {isAdmin && (
                          <button
                            type="button"
                            onClick={() =>
                              onOpenManualEntry({
                                employeeId: row.employee.id,
                                siteId: row.siteId ?? row.employee.primarySiteId,
                                dateKey: selectedDate,
                                punchInAt: row.punchInAt,
                                punchOutAt: row.punchOutAt,
                                status: row.status,
                                reason: row.manualReason,
                              })
                            }
                            title="Add or correct attendance"
                            className="ui-btn-secondary min-h-[30px] px-2.5 py-1 text-[11px]"
                          >
                            <ClipboardEdit className="h-3.5 w-3.5" aria-hidden="true" />
                            <span className="hidden sm:inline">Edit</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onOpenEmployeeDetails(row.employee.id)}
                          aria-label={`Open details for ${row.employee.fullName}`}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-zinc-400 hover:bg-zinc-100 hover:text-zinc-950 transition-colors cursor-pointer"
                        >
                          <ChevronRight className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
                {filteredRows.length === 0 && (
                  <tr>
                    <td colSpan={6} className="py-12 px-6 text-center text-sm text-zinc-500">
                      No employees match this filter for {selectedDate}.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
