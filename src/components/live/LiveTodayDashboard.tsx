import { useMemo, useState } from 'react';
import { Building2, Calendar, ChevronRight, ClipboardEdit, List } from 'lucide-react';
import {
  STATUS_LABELS,
  addDays,
  formatDubaiTime,
  formatMinutes,
  resolveEmployeeDay,
  statusColorClass,
  type ComputedDayRow,
  type DbAttendanceRow,
  type DbDeploymentRow,
  type DbHolidayRow,
  type DbLeaveRow,
  type DbLeaveTypeRef,
} from '../../lib/attendanceCalc';
import { formatDubaiDateKey } from '../../lib/time';
import type { EmployeeRecord, ScheduleRecord, SiteRecord } from '../../types/attendance';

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

  const baseRows = useMemo(() => {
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
      )
      .filter((r) => siteFilter === 'all' || r.siteId === siteFilter);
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
    siteFilter,
    todayKey,
  ]);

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
      return a.name.localeCompare(b.name);
    });
  }, [filteredRows, siteById]);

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
          <h2 className="text-2xl font-bold tracking-tight text-zinc-950">
            {isToday ? 'Live attendance' : 'Attendance history'}
          </h2>
          <p className="mt-1 text-sm text-zinc-500">
            Showing <span className="font-mono font-semibold text-zinc-900">{selectedDate}</span>{' '}
            (Asia/Dubai). See active, late, and overtime staff across every site.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSelectedDate(todayKey)}
            className={`min-h-[38px] rounded-lg px-3 py-1.5 text-xs font-semibold border cursor-pointer ${
              isToday
                ? 'bg-zinc-900 text-white border-zinc-900'
                : 'bg-white text-zinc-700 border-zinc-200 hover:bg-zinc-50'
            }`}
          >
            Today
          </button>
          <button
            type="button"
            onClick={() => setSelectedDate(addDays(todayKey, -1))}
            className={`min-h-[38px] rounded-lg px-3 py-1.5 text-xs font-semibold border cursor-pointer ${
              selectedDate === addDays(todayKey, -1)
                ? 'bg-zinc-900 text-white border-zinc-900'
                : 'bg-white text-zinc-700 border-zinc-200 hover:bg-zinc-50'
            }`}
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
              aria-label="Select date"
              max={todayKey}
              value={selectedDate}
              onChange={(e) => {
                if (e.target.value) setSelectedDate(e.target.value);
              }}
              className="h-[38px] rounded-lg border border-zinc-200 bg-white pl-9 pr-3 font-mono text-xs font-semibold text-zinc-800 focus:border-zinc-900 focus:outline-none"
            />
          </div>
          <select
            aria-label="Filter by site"
            value={siteFilter}
            onChange={(e) => setSiteFilter(e.target.value)}
            className="h-[38px] rounded-lg border border-zinc-200 bg-white px-3 text-xs font-semibold text-zinc-700 focus:border-zinc-900 focus:outline-none"
          >
            <option value="all">All sites</option>
            {sites.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Interactive KPI summary cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          {
            id: 'active' as QuickFilter,
            label: isToday ? 'Active / Present' : 'Present / Worked',
            value: String(presentCount),
            note: isToday ? `${activeNowCount} currently punched in` : 'Completed shifts',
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
            note: totalOvertimeMin > 0 ? `${formatMinutes(totalOvertimeMin)} total OT` : 'Souq Extra DIP only',
          },
          {
            id: 'absent' as QuickFilter,
            label: 'Absent / Leave',
            value: `${absentOrMissing} / ${sickLeaveCount + annualLeaveCount + otherLeaveOrHoliday}`,
            note: `${sickLeaveCount} sick · ${annualLeaveCount} annual`,
          },
        ].map((card) => (
          <button
            key={card.label}
            type="button"
            onClick={() =>
              setQuickFilter((prev) => (prev === card.id ? 'all' : card.id))
            }
            className={`text-left rounded-xl border p-5 transition-colors cursor-pointer ${
              quickFilter === card.id
                ? 'border-zinc-900 bg-zinc-900 text-white'
                : 'border-zinc-200 bg-white hover:border-zinc-300'
            }`}
          >
            <p
              className={`text-xs font-medium ${
                quickFilter === card.id ? 'text-zinc-300' : 'text-zinc-500'
              }`}
            >
              {card.label}
            </p>
            <p
              className={`mt-2 font-mono text-3xl font-bold tabular-nums ${
                quickFilter === card.id ? 'text-white' : 'text-zinc-950'
              }`}
            >
              {card.value}
            </p>
            <p
              className={`mt-1 text-xs ${
                quickFilter === card.id ? 'text-zinc-300' : 'text-zinc-500'
              }`}
            >
              {card.note}
            </p>
          </button>
        ))}
      </div>

      {/* Filter & view switch toolbar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-1.5">
          {filterChips.map((chip) => (
            <button
              key={chip.id}
              type="button"
              onClick={() => setQuickFilter(chip.id)}
              className={`rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                quickFilter === chip.id
                  ? 'border-zinc-900 bg-zinc-900 text-white'
                  : 'border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50'
              }`}
            >
              {chip.label}{' '}
              <span
                className={`ml-1 font-mono ${
                  quickFilter === chip.id ? 'text-zinc-300' : 'text-zinc-400'
                }`}
              >
                {chip.count}
              </span>
            </button>
          ))}
        </div>

        <div className="inline-flex items-center gap-1 rounded-lg bg-zinc-200/70 p-1 w-fit shrink-0">
          <button
            type="button"
            onClick={() => setViewMode('by-site')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold cursor-pointer ${
              viewMode === 'by-site'
                ? 'bg-white text-zinc-950 shadow-sm'
                : 'text-zinc-600 hover:text-zinc-900'
            }`}
          >
            <Building2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>By site</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode('table')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold cursor-pointer ${
              viewMode === 'table'
                ? 'bg-white text-zinc-950 shadow-sm'
                : 'text-zinc-600 hover:text-zinc-900'
            }`}
          >
            <List className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Table</span>
          </button>
        </div>
      </div>

      {/* Grouped by site view */}
      {viewMode === 'by-site' ? (
        <div className="space-y-4">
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

            return (
              <section
                key={group.key}
                className="rounded-xl border border-zinc-200 bg-white overflow-hidden"
              >
                <div className="flex flex-col gap-2 px-6 py-4 bg-zinc-50 border-b border-zinc-200 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <h3 className="text-sm font-bold text-zinc-950">
                      {group.name}{' '}
                      <span className="ml-1 font-mono text-xs font-medium text-zinc-500">
                        ({group.rows.length})
                      </span>
                    </h3>
                  </div>
                  {group.key !== '__off__' && (
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-semibold tabular-nums">
                      <span className="text-emerald-700">
                        {isToday ? `${siteActive} active now` : `${sitePresent} worked`}
                      </span>
                      {siteLate > 0 && (
                        <span className="text-amber-700">{siteLate} late</span>
                      )}
                      {siteAbsent > 0 && (
                        <span className="text-red-700">{siteAbsent} absent</span>
                      )}
                      {siteSick > 0 && (
                        <span className="text-zinc-700">{siteSick} sick leave</span>
                      )}
                      {siteAnnual > 0 && (
                        <span className="text-zinc-700">{siteAnnual} annual leave</span>
                      )}
                      {siteOtMin > 0 && (
                        <span className="text-zinc-900">
                          OT {formatMinutes(siteOtMin)}
                        </span>
                      )}
                    </div>
                  )}
                </div>

                <div className="divide-y divide-zinc-100">
                  {group.rows.map((row) => (
                    <div
                      key={row.employee.id}
                      className="flex flex-col gap-2 px-6 py-3.5 sm:flex-row sm:items-center sm:justify-between hover:bg-zinc-50"
                    >
                      <div className="min-w-0">
                        <button
                          type="button"
                          onClick={() => onOpenEmployeeDetails(row.employee.id)}
                          className="text-left group cursor-pointer"
                        >
                          <p className="text-sm font-semibold text-zinc-900 group-hover:text-emerald-700">
                            {row.employee.fullName}
                            {row.source === 'deployment' && (
                              <span className="ml-1.5 text-[11px] font-semibold text-emerald-700">
                                (Deployed)
                              </span>
                            )}
                          </p>
                          <p className="font-mono text-[11px] text-zinc-500 tabular-nums">
                            {row.shiftLabel !== '—' ? `Shift ${row.shiftLabel}` : row.employee.username}
                            {row.punchInAt && ` · In ${formatDubaiTime(row.punchInAt)}`}
                            {row.punchOutAt
                              ? ` / Out ${formatDubaiTime(row.punchOutAt)}`
                              : row.punchInAt && isToday
                                ? ' · Currently active'
                                : ''}
                          </p>
                        </button>
                      </div>

                      <div className="flex flex-wrap items-center gap-3 shrink-0 text-xs">
                        {row.workedMinutes > 0 && (
                          <span className="font-mono font-semibold text-zinc-800 tabular-nums">
                            {formatMinutes(row.workedMinutes)}
                          </span>
                        )}
                        {row.overtimeMinutes > 0 && (
                          <span className="font-mono font-semibold text-emerald-700 tabular-nums">
                            +{formatMinutes(row.overtimeMinutes)} OT
                          </span>
                        )}
                        <span className={`font-semibold ${statusColorClass(row.status)}`}>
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
                            className="inline-flex h-7 items-center gap-1 rounded-md border border-zinc-200 bg-white px-2 text-[11px] font-semibold text-zinc-700 hover:bg-zinc-900 hover:text-white hover:border-zinc-900 cursor-pointer"
                          >
                            Edit
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onOpenEmployeeDetails(row.employee.id)}
                          aria-label={`Open history for ${row.employee.fullName}`}
                          className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-100 cursor-pointer"
                        >
                          <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            );
          })}

          {groupedBySite.length === 0 && (
            <div className="rounded-xl border border-zinc-200 bg-white py-12 px-6 text-center text-sm text-zinc-500">
              No employees match this filter for {selectedDate}.
            </div>
          )}
        </div>
      ) : (
        /* Table view */
        <div className="rounded-xl border border-zinc-200 bg-white overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-zinc-50 text-xs font-semibold text-zinc-500 border-b border-zinc-200">
                <tr>
                  <th className="py-3 px-6">Employee</th>
                  <th className="py-3 px-4">Site &amp; shift</th>
                  <th className="py-3 px-4">In / Out</th>
                  <th className="py-3 px-4 text-right">Worked / OT</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-6 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {filteredRows.map((row) => (
                  <tr key={row.employee.id} className="hover:bg-zinc-50 transition-colors">
                    <td className="py-3.5 px-6">
                      <button
                        type="button"
                        onClick={() => onOpenEmployeeDetails(row.employee.id)}
                        className="text-left cursor-pointer group"
                      >
                        <p className="font-semibold text-zinc-900 group-hover:text-emerald-700">
                          {row.employee.fullName}
                        </p>
                        <p className="font-mono text-[11px] text-zinc-500">
                          {row.employee.username}
                        </p>
                      </button>
                    </td>
                    <td className="py-3.5 px-4">
                      <p className="text-zinc-800 font-medium">
                        {row.siteName}
                        {row.source === 'deployment' && (
                          <span className="ml-1.5 text-[11px] font-semibold text-emerald-700">
                            (Deployed)
                          </span>
                        )}
                      </p>
                      <p className="font-mono text-[11px] text-zinc-500 tabular-nums">
                        {row.shiftLabel}
                      </p>
                    </td>
                    <td className="py-3.5 px-4 font-mono text-xs text-zinc-800 tabular-nums whitespace-nowrap">
                      {formatDubaiTime(row.punchInAt)} / {formatDubaiTime(row.punchOutAt)}
                      {isRowActive(row) && isToday && (
                        <span className="block text-[11px] font-sans font-semibold text-emerald-700">
                          Active now
                        </span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono text-xs text-zinc-900 tabular-nums whitespace-nowrap">
                      {row.workedMinutes > 0 ? formatMinutes(row.workedMinutes) : '—'}
                      {row.overtimeMinutes > 0 && (
                        <span className="block text-[11px] font-semibold text-emerald-700">
                          +{formatMinutes(row.overtimeMinutes)} OT
                        </span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-xs">
                      <p className={`font-semibold ${statusColorClass(row.status)}`}>
                        {row.status === 'leave' && row.leaveTypeName
                          ? row.leaveTypeName
                          : STATUS_LABELS[row.status]}
                        {row.isManual ? ' · Manual' : ''}
                      </p>
                      {row.note && (
                        <p className="text-[11px] text-zinc-500 truncate max-w-[180px]">
                          {row.note}
                        </p>
                      )}
                    </td>
                    <td className="py-3.5 px-6 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-2">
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
                            className="inline-flex h-8 items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2.5 text-xs font-semibold text-zinc-700 hover:bg-zinc-900 hover:text-white hover:border-zinc-900 transition-colors cursor-pointer"
                          >
                            <ClipboardEdit className="h-3.5 w-3.5" aria-hidden="true" />
                            <span className="hidden sm:inline">Edit</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onOpenEmployeeDetails(row.employee.id)}
                          aria-label={`Open details for ${row.employee.fullName}`}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-100 cursor-pointer"
                        >
                          <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
                {filteredRows.length === 0 && (
                  <tr>
                    <td colSpan={6} className="py-10 px-6 text-center text-sm text-zinc-500">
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
