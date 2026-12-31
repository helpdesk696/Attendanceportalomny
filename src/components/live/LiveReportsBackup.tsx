import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  DatabaseBackup,
  FileSpreadsheet,
  FileText,
  Loader2,
  RefreshCw,
} from 'lucide-react';
import {
  addDays,
  formatDubaiTime,
  formatHoursDecimal,
  formatMinutes,
  resolveEmployeeDay,
  statusColorClass,
  type DbAttendanceRow,
  type DbDeploymentRow,
  type DbHolidayRow,
  type DbLeaveRow,
  type DbLeaveTypeRef,
} from '../../lib/attendanceCalc';
import {
  buildReportSummaries,
  downloadJsonFile,
  expandDateRange,
  exportExcelReport,
  exportPdfReport,
  formatDayStatusLabel,
} from '../../lib/reportExports';
import { supabase } from '../../lib/supabase';
import { formatDubaiDateKey } from '../../lib/time';
import type { EmployeeRecord, ScheduleRecord, SiteRecord } from '../../types/attendance';

interface LiveReportsBackupProps {
  sites: SiteRecord[];
  employees: EmployeeRecord[];
  schedules: ScheduleRecord[];
  deployments: DbDeploymentRow[];
  leaves: DbLeaveRow[];
  leaveTypes: DbLeaveTypeRef[];
  holidays: DbHolidayRow[];
  isAdmin: boolean;
}

const BACKUP_TABLES = [
  'sites',
  'employees',
  'profiles',
  'schedules',
  'deployments',
  'leave_types',
  'leaves',
  'holidays',
  'settings',
  'attendance',
  'punch_attempts',
  'audit_log',
] as const;

async function fetchAllTableRows(table: string): Promise<unknown[]> {
  if (!supabase) return [];
  const pageSize = 1000;
  let from = 0;
  const all: unknown[] = [];

  while (true) {
    const { data, error } = await supabase
      .from(table)
      .select('*')
      .range(from, from + pageSize - 1);
    if (error) throw new Error(`${table}: ${error.message}`);
    if (!data || data.length === 0) break;
    all.push(...data);
    if (data.length < pageSize) break;
    from += pageSize;
  }
  return all;
}

export function LiveReportsBackup({
  sites,
  employees,
  schedules,
  deployments,
  leaves,
  leaveTypes,
  holidays,
  isAdmin,
}: LiveReportsBackupProps) {
  const todayKey = formatDubaiDateKey();
  const monthStart = `${todayKey.slice(0, 7)}-01`;

  const [fromDate, setFromDate] = useState(monthStart);
  const [toDate, setToDate] = useState(todayKey);
  const [siteFilter, setSiteFilter] = useState('all');
  const [employeeFilter, setEmployeeFilter] = useState('all');
  const [viewTab, setViewTab] = useState<'employee' | 'site' | 'detail'>('employee');
  const [includeDetailInPdf, setIncludeDetailInPdf] = useState(true);

  const [rangeAttendance, setRangeAttendance] = useState<DbAttendanceRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState<'xlsx' | 'pdf' | 'backup' | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );

  const siteById = useMemo(
    () => Object.fromEntries(sites.map((s) => [s.id, s])),
    [sites]
  );

  const loadRangeAttendance = useCallback(async () => {
    if (!supabase || !fromDate || !toDate || toDate < fromDate) return;
    setLoading(true);
    setFeedback(null);

    const pageSize = 1000;
    let offset = 0;
    const collected: DbAttendanceRow[] = [];

    while (true) {
      const { data, error } = await supabase
        .from('attendance')
        .select(
          'id, employee_id, shift_date, site_id, schedule_source, scheduled_start, scheduled_end, punch_in_at, punch_out_at, worked_minutes, regular_minutes, overtime_minutes, is_late, is_early_departure, is_half_day, is_missing_punch_out, is_manual, manual_reason, status'
        )
        .gte('shift_date', fromDate)
        .lte('shift_date', toDate)
        .order('shift_date', { ascending: true })
        .range(offset, offset + pageSize - 1);

      if (error) {
        setFeedback({ type: 'error', text: error.message });
        setLoading(false);
        return;
      }
      if (!data || data.length === 0) break;
      collected.push(...(data as DbAttendanceRow[]));
      if (data.length < pageSize) break;
      offset += pageSize;
    }

    setRangeAttendance(collected);
    setLoading(false);
  }, [fromDate, toDate]);

  useEffect(() => {
    void loadRangeAttendance();
  }, [loadRangeAttendance]);

  const applyPreset = (preset: 'last7' | 'thisMonth' | 'lastMonth' | 'last30') => {
    if (preset === 'last7') {
      setFromDate(addDays(todayKey, -6));
      setToDate(todayKey);
    } else if (preset === 'last30') {
      setFromDate(addDays(todayKey, -29));
      setToDate(todayKey);
    } else if (preset === 'thisMonth') {
      setFromDate(`${todayKey.slice(0, 7)}-01`);
      setToDate(todayKey);
    } else {
      const [y, m] = todayKey.split('-').map(Number);
      const prevYear = m === 1 ? y - 1 : y;
      const prevMonth = m === 1 ? 12 : m - 1;
      const lastDay = new Date(Date.UTC(prevYear, prevMonth, 0)).getUTCDate();
      setFromDate(`${prevYear}-${String(prevMonth).padStart(2, '0')}-01`);
      setToDate(
        `${prevYear}-${String(prevMonth).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`
      );
    }
  };

  const detailRows = useMemo(() => {
    const dateKeys = expandDateRange(fromDate, toDate);
    const activeEmps = employees.filter(
      (e) => e.isActive && (employeeFilter === 'all' || e.id === employeeFilter)
    );
    const out = [];
    for (const dateKey of dateKeys) {
      for (const emp of activeEmps) {
        const resolved = resolveEmployeeDay({
          employee: emp,
          dateKey,
          todayKey,
          sites: siteById,
          schedules,
          deployments,
          leaves,
          leaveTypes,
          holidays,
          attendance: rangeAttendance,
        });
        if (siteFilter !== 'all' && resolved.siteId !== siteFilter) continue;
        out.push(resolved);
      }
    }
    return out;
  }, [
    deployments,
    employeeFilter,
    employees,
    fromDate,
    holidays,
    leaves,
    leaveTypes,
    rangeAttendance,
    schedules,
    siteById,
    siteFilter,
    toDate,
    todayKey,
  ]);

  const { employeeSummaries, siteSummaries } = useMemo(
    () =>
      buildReportSummaries({
        rows: detailRows,
        employees,
        sites,
        siteFilter,
        employeeFilter,
      }),
    [detailRows, employeeFilter, employees, siteFilter, sites]
  );

  const filterLabel = useMemo(() => {
    const sitePart =
      siteFilter === 'all' ? 'All sites' : siteById[siteFilter]?.name ?? 'Selected site';
    const empPart =
      employeeFilter === 'all'
        ? 'All employees'
        : employees.find((e) => e.id === employeeFilter)?.fullName ?? 'Selected employee';
    return `${sitePart} · ${empPart}`;
  }, [employeeFilter, employees, siteById, siteFilter]);

  const handleExportExcel = async () => {
    setExporting('xlsx');
    setFeedback(null);
    try {
      await exportExcelReport({
        fromDate,
        toDate,
        filterLabel,
        employeeSummaries,
        siteSummaries,
        detailRows,
      });
      setFeedback({ type: 'success', text: 'Excel report (.xlsx) downloaded.' });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Could not build Excel file.',
      });
    } finally {
      setExporting(null);
    }
  };

  const handleExportPdf = async () => {
    setExporting('pdf');
    setFeedback(null);
    try {
      await exportPdfReport({
        fromDate,
        toDate,
        filterLabel,
        employeeSummaries,
        siteSummaries,
        detailRows,
        includeDailyDetail: includeDetailInPdf,
      });
      setFeedback({ type: 'success', text: 'PDF report (.pdf) downloaded.' });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Could not build PDF file.',
      });
    } finally {
      setExporting(null);
    }
  };

  const handleBackup = async () => {
    if (!isAdmin) return;
    setExporting('backup');
    setFeedback(null);
    try {
      const payload: Record<string, unknown> = {
        exportedAt: new Date().toISOString(),
        timezone: 'Asia/Dubai',
        tables: {},
      };
      const tablesObj: Record<string, unknown[]> = {};
      for (const table of BACKUP_TABLES) {
        tablesObj[table] = await fetchAllTableRows(table);
      }
      payload.tables = tablesObj;
      downloadJsonFile(payload, `omnypark-backup-${todayKey}.json`);
      setFeedback({
        type: 'success',
        text: `Full backup saved (${Object.values(tablesObj).reduce((s, a) => s + a.length, 0)} total rows across ${BACKUP_TABLES.length} tables).`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Backup export failed.',
      });
    } finally {
      setExporting(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-zinc-950">
            Reports{isAdmin ? ' & backup' : ''}
          </h2>
          <p className="mt-1 text-sm text-zinc-500">
            Generate monthly or custom date-range Excel and PDF reports showing present, late,
            absent, sick leave, annual leave, holidays, manual entries, and overtime.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadRangeAttendance()}
          disabled={loading}
          className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 cursor-pointer shrink-0"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh data</span>
        </button>
      </div>

      {/* Filters & Downloads */}
      <div className="rounded-xl border border-zinc-200 bg-white p-5 space-y-4">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="text-zinc-500 font-medium mr-1">Quick range:</span>
          {[
            { id: 'last7' as const, label: 'Last 7 days' },
            { id: 'thisMonth' as const, label: 'This month' },
            { id: 'lastMonth' as const, label: 'Last month' },
            { id: 'last30' as const, label: 'Last 30 days' },
          ].map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => applyPreset(p.id)}
              className="rounded-md border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 font-semibold text-zinc-700 hover:bg-zinc-100 cursor-pointer"
            >
              {p.label}
            </button>
          ))}
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label htmlFor="rep-from" className="block text-xs font-semibold text-zinc-700">
              From date
            </label>
            <input
              id="rep-from"
              type="date"
              max={toDate}
              value={fromDate}
              onChange={(e) => {
                if (e.target.value) setFromDate(e.target.value);
              }}
              className="mt-1 h-10 w-full rounded-lg border border-zinc-300 px-3 font-mono text-xs text-zinc-900"
            />
          </div>
          <div>
            <label htmlFor="rep-to" className="block text-xs font-semibold text-zinc-700">
              To date
            </label>
            <input
              id="rep-to"
              type="date"
              min={fromDate}
              max={todayKey}
              value={toDate}
              onChange={(e) => {
                if (e.target.value) setToDate(e.target.value);
              }}
              className="mt-1 h-10 w-full rounded-lg border border-zinc-300 px-3 font-mono text-xs text-zinc-900"
            />
          </div>
          <div>
            <label htmlFor="rep-site" className="block text-xs font-semibold text-zinc-700">
              Site
            </label>
            <select
              id="rep-site"
              value={siteFilter}
              onChange={(e) => setSiteFilter(e.target.value)}
              className="mt-1 h-10 w-full rounded-lg border border-zinc-300 bg-white px-3 text-xs text-zinc-900"
            >
              <option value="all">All sites</option>
              {sites.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="rep-emp" className="block text-xs font-semibold text-zinc-700">
              Employee
            </label>
            <select
              id="rep-emp"
              value={employeeFilter}
              onChange={(e) => setEmployeeFilter(e.target.value)}
              className="mt-1 h-10 w-full rounded-lg border border-zinc-300 bg-white px-3 text-xs text-zinc-900"
            >
              <option value="all">All employees</option>
              {employees.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.fullName}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex flex-col gap-3 pt-2 border-t border-zinc-100 sm:flex-row sm:items-center sm:justify-between">
          <label className="inline-flex items-center gap-2 text-xs text-zinc-600">
            <input
              type="checkbox"
              checked={includeDetailInPdf}
              onChange={(e) => setIncludeDetailInPdf(e.target.checked)}
              className="rounded border-zinc-300"
            />
            <span>Include daily attendance log pages in PDF</span>
          </label>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={loading || exporting !== null}
              onClick={() => void handleExportExcel()}
              className="inline-flex h-10 items-center gap-2 rounded-lg bg-emerald-700 px-4 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-60 cursor-pointer"
            >
              {exporting === 'xlsx' ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <FileSpreadsheet className="h-4 w-4" />
              )}
              <span>Download Excel</span>
            </button>
            <button
              type="button"
              disabled={loading || exporting !== null}
              onClick={() => void handleExportPdf()}
              className="inline-flex h-10 items-center gap-2 rounded-lg bg-zinc-900 px-4 text-xs font-semibold text-white hover:bg-zinc-800 disabled:opacity-60 cursor-pointer"
            >
              {exporting === 'pdf' ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <FileText className="h-4 w-4" />
              )}
              <span>Download PDF</span>
            </button>
          </div>
        </div>

        {feedback && (
          <div
            className={`rounded-lg border px-3.5 py-2.5 text-xs font-medium ${
              feedback.type === 'success'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                : 'border-red-200 bg-red-50 text-red-800'
            }`}
          >
            {feedback.text}
          </div>
        )}
      </div>

      {/* Preview Tabs */}
      <div className="inline-flex items-center gap-1 rounded-lg bg-zinc-200/70 p-1">
        {[
          { id: 'employee' as const, label: `By employee (${employeeSummaries.length})` },
          { id: 'site' as const, label: `By site (${siteSummaries.length})` },
          { id: 'detail' as const, label: `Daily detail (${detailRows.length})` },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setViewTab(tab.id)}
            className={`rounded-md px-3 py-1.5 text-xs font-semibold cursor-pointer ${
              viewTab === tab.id ? 'bg-white text-zinc-950 shadow-sm' : 'text-zinc-600'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className="rounded-xl border border-zinc-200 bg-white overflow-hidden">
        {loading ? (
          <div className="flex items-center justify-center py-16 gap-2 text-sm text-zinc-500">
            <Loader2 className="h-4 w-4 animate-spin" />
            <span>Building report for {fromDate} to {toDate}…</span>
          </div>
        ) : viewTab === 'employee' ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-zinc-50 font-semibold text-zinc-500 border-b border-zinc-200">
                <tr>
                  <th className="py-3 px-5">Employee</th>
                  <th className="py-3 px-3 text-right">Present</th>
                  <th className="py-3 px-3 text-right">Late</th>
                  <th className="py-3 px-3 text-right">Absent</th>
                  <th className="py-3 px-3 text-right">Sick</th>
                  <th className="py-3 px-3 text-right">Annual</th>
                  <th className="py-3 px-3 text-right">Manual</th>
                  <th className="py-3 px-3 text-right">Worked</th>
                  <th className="py-3 px-5 text-right">OT</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {employeeSummaries.map((e) => (
                  <tr key={e.employeeId} className="hover:bg-zinc-50">
                    <td className="py-3 px-5">
                      <p className="font-semibold text-zinc-900">{e.employeeName}</p>
                      <p className="text-[11px] text-zinc-500">{e.primarySiteName}</p>
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums">{e.presentDays}</td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-amber-700">
                      {e.lateDays}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-red-700">
                      {e.absentDays + e.missingOutDays}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums">{e.sickLeaveDays}</td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums">{e.annualLeaveDays}</td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums">{e.manualEntries}</td>
                    <td className="py-3 px-3 text-right font-mono font-semibold text-zinc-900 tabular-nums whitespace-nowrap">
                      {formatHoursDecimal(e.workedMinutes)}h
                    </td>
                    <td className="py-3 px-5 text-right font-mono font-semibold text-emerald-700 tabular-nums whitespace-nowrap">
                      {e.overtimeMinutes > 0 ? `${formatHoursDecimal(e.overtimeMinutes)}h` : '0.00h'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : viewTab === 'site' ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-zinc-50 font-semibold text-zinc-500 border-b border-zinc-200">
                <tr>
                  <th className="py-3 px-5">Site</th>
                  <th className="py-3 px-3 text-right">Worked shifts</th>
                  <th className="py-3 px-3 text-right">Late</th>
                  <th className="py-3 px-3 text-right">Absent</th>
                  <th className="py-3 px-3 text-right">Sick</th>
                  <th className="py-3 px-3 text-right">Annual</th>
                  <th className="py-3 px-3 text-right">Manual</th>
                  <th className="py-3 px-3 text-right">Worked hrs</th>
                  <th className="py-3 px-5 text-right">OT hrs</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {siteSummaries.map((s) => (
                  <tr key={s.siteId} className="hover:bg-zinc-50">
                    <td className="py-3 px-5 font-semibold text-zinc-900">{s.siteName}</td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums">{s.workedShifts}</td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-amber-700">
                      {s.lateShifts}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-red-700">
                      {s.absentShifts}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums">{s.sickLeaveDays}</td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums">{s.annualLeaveDays}</td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums">{s.manualEntries}</td>
                    <td className="py-3 px-3 text-right font-mono font-semibold text-zinc-900 tabular-nums whitespace-nowrap">
                      {formatHoursDecimal(s.workedMinutes)}h
                    </td>
                    <td className="py-3 px-5 text-right font-mono font-semibold text-emerald-700 tabular-nums whitespace-nowrap">
                      {s.overtimeMinutes > 0 ? `${formatHoursDecimal(s.overtimeMinutes)}h` : '0.00h'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-zinc-50 font-semibold text-zinc-500 border-b border-zinc-200">
                <tr>
                  <th className="py-3 px-5">Date</th>
                  <th className="py-3 px-3">Employee</th>
                  <th className="py-3 px-3">Site</th>
                  <th className="py-3 px-3">In / Out</th>
                  <th className="py-3 px-3 text-right">Worked / OT</th>
                  <th className="py-3 px-5">Status / Leave</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {detailRows.slice(0, 250).map((r) => (
                  <tr key={`${r.dateKey}-${r.employee.id}`} className="hover:bg-zinc-50">
                    <td className="py-2.5 px-5 font-mono text-zinc-700 whitespace-nowrap">
                      {r.dateKey}
                    </td>
                    <td className="py-2.5 px-3 font-medium text-zinc-900">
                      {r.employee.fullName}
                    </td>
                    <td className="py-2.5 px-3 text-zinc-700">{r.siteName}</td>
                    <td className="py-2.5 px-3 font-mono text-zinc-700 tabular-nums whitespace-nowrap">
                      {formatDubaiTime(r.punchInAt)} / {formatDubaiTime(r.punchOutAt)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono text-zinc-900 tabular-nums whitespace-nowrap">
                      {r.workedMinutes > 0 ? formatMinutes(r.workedMinutes) : '—'}
                      {r.overtimeMinutes > 0 && (
                        <span className="ml-1 text-emerald-700 font-semibold">
                          (+{formatMinutes(r.overtimeMinutes)})
                        </span>
                      )}
                    </td>
                    <td className={`py-2.5 px-5 font-semibold ${statusColorClass(r.status)}`}>
                      {formatDayStatusLabel(r)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {detailRows.length > 250 && (
              <p className="px-5 py-3 text-xs text-zinc-500 border-t border-zinc-100 bg-zinc-50">
                Showing first 250 of {detailRows.length} rows in preview. The Excel and PDF
                downloads include all {detailRows.length} rows.
              </p>
            )}
          </div>
        )}
      </div>

      {/* Admin-only JSON Backup */}
      {isAdmin && (
        <section className="rounded-xl border border-zinc-200 bg-white p-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="text-sm font-bold text-zinc-950">Full JSON backup (Admin only)</h3>
            <p className="mt-1 text-xs text-zinc-500 max-w-xl">
              Download a complete backup file of every Omnypark table (sites, employees,
              schedules, deployments, leaves, holidays, attendance, scan log, audit log, and
              settings) to keep safely on your computer or Google Drive.
            </p>
          </div>
          <button
            type="button"
            disabled={exporting !== null}
            onClick={() => void handleBackup()}
            className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-zinc-900 bg-white px-4 text-xs font-semibold text-zinc-950 hover:bg-zinc-900 hover:text-white transition-colors disabled:opacity-60 cursor-pointer shrink-0"
          >
            {exporting === 'backup' ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <DatabaseBackup className="h-4 w-4" />
            )}
            <span>Export all data</span>
          </button>
        </section>
      )}
    </div>
  );
}
