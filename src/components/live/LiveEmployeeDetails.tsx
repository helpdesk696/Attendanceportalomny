import { useMemo, useState } from 'react';
import {
  STATUS_LABELS,
  formatDubaiTime,
  formatMinutes,
  getMonthDateKeys,
  resolveEmployeeDay,
  statusColorClass,
  type DbAttendanceRow,
  type DbDeploymentRow,
  type DbHolidayRow,
  type DbLeaveRow,
  type DbLeaveTypeRef,
} from '../../lib/attendanceCalc';
import { formatDubaiDateKey } from '../../lib/time';
import type { EmployeeRecord, ScheduleRecord, SiteRecord } from '../../types/attendance';
import { SiteBadge } from '../common/SiteBadge';

const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

interface LiveEmployeeDetailsProps {
  employee: EmployeeRecord;
  employees: EmployeeRecord[];
  sites: SiteRecord[];
  schedules: ScheduleRecord[];
  deployments: DbDeploymentRow[];
  leaves: DbLeaveRow[];
  leaveTypes: DbLeaveTypeRef[];
  holidays: DbHolidayRow[];
  attendance: DbAttendanceRow[];
  isAdmin: boolean;
  onSelectEmployee: (id: string) => void;
  onBack: () => void;
  onOpenManualEntry?: (prefill: {
    employeeId: string;
    siteId: string;
    dateKey: string;
    punchInAt?: string | null;
    punchOutAt?: string | null;
    status?: string;
    reason?: string | null;
  }) => void;
}

export function LiveEmployeeDetails({
  employee,
  employees,
  sites,
  schedules,
  deployments,
  leaves,
  leaveTypes,
  holidays,
  attendance,
  isAdmin,
  onSelectEmployee,
  onBack,
  onOpenManualEntry,
}: LiveEmployeeDetailsProps) {
  const todayKey = formatDubaiDateKey();
  const currentMonthKey = todayKey.slice(0, 7);
  const [monthKey, setMonthKey] = useState(currentMonthKey);

  const siteById = useMemo(() => {
    const map: Record<string, SiteRecord> = {};
    for (const s of sites) map[s.id] = s;
    return map;
  }, [sites]);

  const monthRows = useMemo(() => {
    const dateKeys = getMonthDateKeys(
      monthKey,
      monthKey === currentMonthKey ? todayKey : undefined
    );
    return dateKeys
      .map((dateKey) =>
        resolveEmployeeDay({
          employee,
          dateKey,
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
      .reverse();
  }, [
    attendance,
    currentMonthKey,
    deployments,
    employee,
    holidays,
    leaves,
    leaveTypes,
    monthKey,
    schedules,
    siteById,
    todayKey,
  ]);

  const totals = useMemo(() => {
    let present = 0;
    let late = 0;
    let absent = 0;
    let halfDay = 0;
    let workedMin = 0;
    let otMin = 0;
    let sickDays = 0;
    let annualDays = 0;
    let otherLeaveDays = 0;
    let manualCount = 0;

    for (const r of monthRows) {
      if (['present', 'late', 'half_day'].includes(r.status)) present++;
      if (r.isLate) late++;
      if (r.status === 'absent' || r.status === 'missing_punch_out') absent++;
      if (r.status === 'half_day') halfDay++;
      if (r.status === 'leave') {
        if (r.leaveTypeCode === 'sick') sickDays++;
        else if (r.leaveTypeCode === 'annual') annualDays++;
        else otherLeaveDays++;
      }
      if (r.isManual) manualCount++;
      workedMin += r.workedMinutes;
      otMin += r.overtimeMinutes;
    }

    return {
      present,
      late,
      absent,
      halfDay,
      workedMin,
      otMin,
      sickDays,
      annualDays,
      otherLeaveDays,
      manualCount,
    };
  }, [monthRows]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-2xl sm:text-[26px] font-bold tracking-[-0.025em] text-zinc-950">
            {employee.fullName}
          </h2>
          <div className="mt-1.5 flex flex-wrap items-center gap-2 text-sm text-zinc-500">
            <span className="font-mono text-xs font-semibold text-zinc-700">
              {employee.username}
            </span>
            <SiteBadge site={siteById[employee.primarySiteId]} compact />
            {employee.isReliever && (
              <span className="text-xs font-semibold text-zinc-600">· Reliever</span>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="month"
            aria-label="Select month"
            max={currentMonthKey}
            value={monthKey}
            onChange={(e) => {
              if (e.target.value) setMonthKey(e.target.value);
            }}
            className="ui-input-sm h-10 px-3 font-mono font-semibold text-zinc-800"
          />
          <select
            aria-label="Switch employee"
            value={employee.id}
            onChange={(e) => onSelectEmployee(e.target.value)}
            className="ui-input-sm h-10 px-3 text-sm font-medium text-zinc-800"
          >
            {employees.map((e) => (
              <option key={e.id} value={e.id}>
                {e.fullName}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={onBack}
            className="ui-btn-secondary min-h-[40px]"
          >
            Back
          </button>
        </div>
      </div>

      {/* Fused hairline stat strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 rounded-xl border border-zinc-200/90 bg-white overflow-hidden divide-x divide-y sm:divide-y-0 divide-zinc-200/80">
        {[
          {
            label: 'Present days',
            value: String(totals.present),
            sub: `${totals.halfDay} half-day · ${totals.manualCount} manual`,
          },
          {
            label: 'Late / Absent',
            value: `${totals.late} / ${totals.absent}`,
            sub: 'Needs review',
          },
          {
            label: 'Sick / Annual leave',
            value: `${totals.sickDays} / ${totals.annualDays}`,
            sub:
              totals.otherLeaveDays > 0
                ? `+${totals.otherLeaveDays} other leave`
                : 'Approved leave',
          },
          {
            label: 'Worked / OT',
            value: formatMinutes(totals.workedMin),
            sub:
              totals.otMin > 0 ? `+${formatMinutes(totals.otMin)} OT` : '0m overtime',
          },
        ].map((stat) => (
          <div key={stat.label} className="px-5 py-5 text-center flex flex-col items-center justify-center">
            <p className="text-xs font-medium text-zinc-500">{stat.label}</p>
            <p className="mt-2.5 num-kpi text-[28px] sm:text-[32px] text-zinc-950">
              {stat.value}
            </p>
            <p className="mt-1.5 text-[11px] text-zinc-500 tabular-nums">{stat.sub}</p>
          </div>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="lg:col-span-4 ui-panel h-fit">
          <div className="px-5 py-3.5 bg-[#fafaf9] border-b border-zinc-200/80">
            <h3 className="text-sm font-bold text-zinc-950">Weekly schedule</h3>
          </div>
          <div className="divide-y divide-zinc-100">
            {DAY_NAMES.map((day, idx) => {
              const row = schedules.find(
                (s) => s.employeeId === employee.id && s.weekday === idx
              );
              return (
                <div
                  key={day}
                  className="flex items-center justify-between px-5 py-3 text-xs"
                >
                  <span className="font-semibold text-zinc-900 w-9">{day}</span>
                  <span className={!row || row.isOff ? 'text-zinc-400' : 'text-zinc-700'}>
                    {!row || row.isOff ? (
                      'Weekly off'
                    ) : row.siteId ? (
                      <SiteBadge site={siteById[row.siteId]} compact />
                    ) : (
                      '—'
                    )}
                  </span>
                  <span className="num-strong text-zinc-950">
                    {!row || row.isOff || !row.shiftStart || !row.shiftEnd
                      ? '—'
                      : `${row.shiftStart.slice(0, 5)}–${row.shiftEnd.slice(0, 5)}`}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        <div className="lg:col-span-8 ui-panel">
          <div className="px-5 py-3.5 bg-[#fafaf9] border-b border-zinc-200/80 flex items-center justify-between">
            <h3 className="text-sm font-bold text-zinc-950">Daily log</h3>
            <span className="font-mono text-xs text-zinc-500 tabular-nums">{monthKey}</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="ui-table-head bg-white">
                <tr>
                  <th className="py-2.5 px-5">Date</th>
                  <th className="py-2.5 px-3">Site</th>
                  <th className="py-2.5 px-3 text-center">In / Out</th>
                  <th className="py-2.5 px-3 text-center">Worked / OT</th>
                  <th className="py-2.5 px-5">Status</th>
                  {isAdmin && onOpenManualEntry && (
                    <th className="py-2.5 px-5 text-right">Correct</th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {monthRows.map((row) => (
                  <tr key={row.dateKey} className="hover:bg-[#fafaf9] transition-colors">
                    <td className="py-2.5 px-5 num-strong text-zinc-950 whitespace-nowrap">
                      {row.dateKey}
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <SiteBadge
                          site={row.siteId ? siteById[row.siteId] : null}
                          name={row.siteName}
                          compact
                        />
                        {row.source === 'deployment' && (
                          <span className="text-[10px] font-semibold text-emerald-700">
                            Deployed
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-2.5 px-3 text-center num-strong text-zinc-800 whitespace-nowrap">
                      {formatDubaiTime(row.punchInAt)} / {formatDubaiTime(row.punchOutAt)}
                    </td>
                    <td className="py-2.5 px-3 text-center num-strong text-zinc-950 whitespace-nowrap">
                      {row.workedMinutes > 0 ? formatMinutes(row.workedMinutes) : '—'}
                      {row.overtimeMinutes > 0 && (
                        <span className="ml-1 text-emerald-700">
                          (+{formatMinutes(row.overtimeMinutes)})
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-5">
                      <span className={`font-semibold ${statusColorClass(row.status)}`}>
                        {row.status === 'leave' && row.leaveTypeName
                          ? row.leaveTypeName
                          : STATUS_LABELS[row.status]}
                        {row.isManual ? ' · Manual' : ''}
                      </span>
                    </td>
                    {isAdmin && onOpenManualEntry && (
                      <td className="py-2.5 px-5 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() =>
                            onOpenManualEntry({
                              employeeId: employee.id,
                              siteId: row.siteId ?? employee.primarySiteId,
                              dateKey: row.dateKey,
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
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
