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
          <h2 className="text-2xl font-bold tracking-tight text-zinc-950">
            {employee.fullName}
          </h2>
          <p className="mt-1 text-sm text-zinc-500">
            <span className="font-mono text-xs">{employee.username}</span> ·{' '}
            {siteById[employee.primarySiteId]?.name ?? 'Site'}
            {employee.isReliever ? ' · Reliever' : ''}
          </p>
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
            className="h-10 rounded-lg border border-zinc-200 bg-white px-3 font-mono text-xs font-semibold text-zinc-800 focus:border-zinc-900 focus:outline-none"
          />
          <select
            aria-label="Switch employee"
            value={employee.id}
            onChange={(e) => onSelectEmployee(e.target.value)}
            className="h-10 rounded-lg border border-zinc-200 bg-white px-3 text-sm font-medium text-zinc-800 focus:border-zinc-900 focus:outline-none"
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
            className="h-10 rounded-lg border border-zinc-200 bg-white px-3.5 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 cursor-pointer"
          >
            Back
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        {[
          { label: 'Present days', value: String(totals.present), sub: `${totals.halfDay} half-day · ${totals.manualCount} manual` },
          { label: 'Late / Absent', value: `${totals.late} / ${totals.absent}`, sub: 'Needs review' },
          { label: 'Sick / Annual leave', value: `${totals.sickDays} / ${totals.annualDays}`, sub: totals.otherLeaveDays > 0 ? `+${totals.otherLeaveDays} other leave` : 'Approved leave' },
          { label: 'Worked / OT', value: formatMinutes(totals.workedMin), sub: totals.otMin > 0 ? `+${formatMinutes(totals.otMin)} OT` : '0m overtime' },
        ].map((stat) => (
          <div
            key={stat.label}
            className="rounded-xl border border-zinc-200 bg-white p-5"
          >
            <p className="text-xs font-medium text-zinc-500">{stat.label}</p>
            <p className="mt-2 font-mono text-2xl font-bold text-zinc-950 tabular-nums">
              {stat.value}
            </p>
            <p className="mt-1 text-[11px] text-zinc-500">{stat.sub}</p>
          </div>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="lg:col-span-4 rounded-xl border border-zinc-200 bg-white overflow-hidden h-fit">
          <div className="px-5 py-4 border-b border-zinc-200">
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
                    {!row || row.isOff
                      ? 'Weekly off'
                      : row.siteId
                        ? siteById[row.siteId]?.name ?? 'Site'
                        : '—'}
                  </span>
                  <span className="font-mono font-semibold text-zinc-900 tabular-nums">
                    {!row || row.isOff || !row.shiftStart || !row.shiftEnd
                      ? '—'
                      : `${row.shiftStart.slice(0, 5)}–${row.shiftEnd.slice(0, 5)}`}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        <div className="lg:col-span-8 rounded-xl border border-zinc-200 bg-white overflow-hidden">
          <div className="px-5 py-4 border-b border-zinc-200">
            <h3 className="text-sm font-bold text-zinc-950">
              Daily log ({monthKey})
            </h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-zinc-50 font-semibold text-zinc-500 border-b border-zinc-200">
                <tr>
                  <th className="py-2.5 px-5">Date</th>
                  <th className="py-2.5 px-3">Site</th>
                  <th className="py-2.5 px-3">In / Out</th>
                  <th className="py-2.5 px-3 text-right">Worked / OT</th>
                  <th className="py-2.5 px-5">Status</th>
                  {isAdmin && onOpenManualEntry && (
                    <th className="py-2.5 px-5 text-right">Correct</th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {monthRows.map((row) => (
                  <tr key={row.dateKey} className="hover:bg-zinc-50">
                    <td className="py-2.5 px-5 font-mono font-semibold text-zinc-900 whitespace-nowrap">
                      {row.dateKey}
                    </td>
                    <td className="py-2.5 px-3 text-zinc-700">
                      {row.siteName}
                      {row.source === 'deployment' && (
                        <span className="ml-1 text-[10px] font-semibold text-emerald-700">
                          (Deployed)
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-zinc-700 tabular-nums whitespace-nowrap">
                      {formatDubaiTime(row.punchInAt)} / {formatDubaiTime(row.punchOutAt)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono text-zinc-900 tabular-nums whitespace-nowrap">
                      {row.workedMinutes > 0 ? formatMinutes(row.workedMinutes) : '—'}
                      {row.overtimeMinutes > 0 && (
                        <span className="ml-1 text-emerald-700 font-semibold">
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
                          className="rounded-md border border-zinc-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-zinc-700 hover:bg-zinc-900 hover:text-white hover:border-zinc-900 cursor-pointer"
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
