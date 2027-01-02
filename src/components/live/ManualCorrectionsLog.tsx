import { useEffect, useState } from 'react';
import { Loader2, Save } from 'lucide-react';
import { formatDubaiDateTime } from '../../lib/attendanceCalc';
import { supabase } from '../../lib/supabase';
import { formatDubaiDateKey } from '../../lib/time';
import type { EmployeeRecord, SiteRecord } from '../../types/attendance';

export interface DbAuditLogRow {
  id: string;
  actor_username: string;
  action: string;
  entity_table: string;
  reason: string;
  created_at: string;
}

export interface DbPunchAttemptRow {
  id: string;
  employee_id: string | null;
  site_id: string | null;
  outcome: string;
  reason: string | null;
  gps_accuracy_m: number | null;
  distance_m: number | null;
  created_at: string;
}

export interface ManualEntryPrefill {
  employeeId: string;
  siteId: string;
  dateKey: string;
  punchInAt?: string | null;
  punchOutAt?: string | null;
  status?: string;
  reason?: string | null;
}

interface ManualCorrectionsLogProps {
  employees: EmployeeRecord[];
  sites: SiteRecord[];
  auditLogs: DbAuditLogRow[];
  punchAttempts: DbPunchAttemptRow[];
  isAdmin: boolean;
  prefill?: ManualEntryPrefill | null;
  onRefresh: () => Promise<void>;
}

const EDITABLE_STATUS_OVERRIDES = new Set([
  'present',
  'late',
  'half_day',
  'absent',
  'missing_punch_out',
  'leave',
  'holiday',
]);

function isoToDubaiHHMM(iso: string | null | undefined, fallback: string): string {
  if (!iso) return fallback;
  const formatted = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Dubai',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(new Date(iso));
  return /^\d{2}:\d{2}$/.test(formatted) ? formatted : fallback;
}

export function ManualCorrectionsLog({
  employees,
  sites,
  auditLogs,
  punchAttempts,
  isAdmin,
  prefill,
  onRefresh,
}: ManualCorrectionsLogProps) {
  const todayKey = formatDubaiDateKey();
  const [subTab, setSubTab] = useState<'manual' | 'audit' | 'attempts'>(
    isAdmin ? 'manual' : 'audit'
  );

  const [employeeId, setEmployeeId] = useState(
    prefill?.employeeId ?? employees[0]?.id ?? ''
  );
  const [siteId, setSiteId] = useState(prefill?.siteId ?? sites[0]?.id ?? '');
  const [fromDate, setFromDate] = useState(prefill?.dateKey ?? todayKey);
  const [toDate, setToDate] = useState(prefill?.dateKey ?? todayKey);
  const [punchInHHMM, setPunchInHHMM] = useState(
    isoToDubaiHHMM(prefill?.punchInAt, '07:30')
  );
  const [punchOutHHMM, setPunchOutHHMM] = useState(
    isoToDubaiHHMM(prefill?.punchOutAt, '16:30')
  );
  const [statusOverride, setStatusOverride] = useState(
    prefill?.status && EDITABLE_STATUS_OVERRIDES.has(prefill.status) ? prefill.status : ''
  );
  const [reason, setReason] = useState(prefill?.reason ?? '');
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );

  useEffect(() => {
    if (prefill) {
      setSubTab('manual');
      setEmployeeId(prefill.employeeId);
      setSiteId(prefill.siteId);
      setFromDate(prefill.dateKey);
      setToDate(prefill.dateKey);
      setPunchInHHMM(isoToDubaiHHMM(prefill.punchInAt, '07:30'));
      setPunchOutHHMM(isoToDubaiHHMM(prefill.punchOutAt, '16:30'));
      setStatusOverride(
        prefill.status && EDITABLE_STATUS_OVERRIDES.has(prefill.status) ? prefill.status : ''
      );
      setReason(prefill.reason ?? '');
      setFeedback(null);
    }
  }, [prefill]);

  const empMap = Object.fromEntries(employees.map((e) => [e.id, e]));
  const siteMap = Object.fromEntries(sites.map((s) => [s.id, s]));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase) return;
    setFeedback(null);

    if (reason.trim().length < 3) {
      setFeedback({
        type: 'error',
        text: 'Enter a clear reason (e.g. "Operations Manager direct site visit" or "Lost phone").',
      });
      return;
    }

    setSaving(true);
    const { data, error } = await supabase.functions.invoke<{
      ok?: boolean;
      message?: string;
      error?: string;
    }>('admin-attendance', {
      body: {
        action: 'upsert_manual',
        employeeId,
        siteId,
        fromDate,
        toDate,
        punchInHHMM: statusOverride === 'absent' || statusOverride === 'leave' || statusOverride === 'holiday' ? '' : punchInHHMM,
        punchOutHHMM: statusOverride === 'absent' || statusOverride === 'leave' || statusOverride === 'holiday' ? '' : punchOutHHMM,
        statusOverride: statusOverride || null,
        reason: reason.trim(),
      },
    });
    setSaving(false);

    if (error) {
      let msg = error.message || 'Could not save manual entry.';
      const ctx = (error as { context?: Response }).context;
      if (ctx && typeof ctx.json === 'function') {
        try {
          const parsed = (await ctx.json()) as { error?: string };
          if (parsed?.error) msg = parsed.error;
        } catch {
          // Keep default message
        }
      }
      if (msg.toLowerCase().includes('failed to send a request')) {
        msg =
          'Could not reach the "admin-attendance" Edge Function. Deploy it in Supabase with "Verify JWT with legacy secret" turned OFF.';
      }
      setFeedback({ type: 'error', text: msg });
      return;
    }

    if (data?.error || !data?.ok) {
      setFeedback({ type: 'error', text: data?.error ?? 'Could not save manual entry.' });
      return;
    }

    setReason('');
    setFeedback({ type: 'success', text: data.message ?? 'Manual entry saved & audited.' });
    await onRefresh();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-2xl sm:text-[26px] font-bold tracking-[-0.025em] text-zinc-950">
            Manual entries &amp; audit log
          </h2>
          <p className="mt-1 text-sm text-zinc-500">
            Record Omnypark Office visits or lost/damaged phone entries. Every update is
            tagged <strong className="text-zinc-900">Manual</strong> and kept permanently in
            the audit log.
          </p>
        </div>

        <div className="ui-segmented w-fit shrink-0">
          {isAdmin && (
            <button
              type="button"
              onClick={() => setSubTab('manual')}
              className={`ui-segmented-btn ${
                subTab === 'manual' ? 'ui-segmented-active' : 'ui-segmented-idle'
              }`}
            >
              Manual entry
            </button>
          )}
          <button
            type="button"
            onClick={() => setSubTab('audit')}
            className={`ui-segmented-btn ${
              subTab === 'audit' ? 'ui-segmented-active' : 'ui-segmented-idle'
            }`}
          >
            Audit log ({auditLogs.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('attempts')}
            className={`ui-segmented-btn ${
              subTab === 'attempts' ? 'ui-segmented-active' : 'ui-segmented-idle'
            }`}
          >
            Scan log ({punchAttempts.length})
          </button>
        </div>
      </div>

      {subTab === 'manual' && isAdmin && (
        <form onSubmit={handleSubmit} className="ui-panel p-6 space-y-5 max-w-3xl">
          {prefill && (
            <div className="rounded-lg border border-zinc-200/90 bg-[#fafaf9] px-3.5 py-2.5 text-xs text-zinc-700 leading-5">
              Correcting attendance for{' '}
              <strong className="text-zinc-950">
                {empMap[prefill.employeeId]?.fullName ?? 'employee'}
              </strong>{' '}
              on <span className="font-mono font-semibold">{prefill.dateKey}</span>. Update the
              times or status below, confirm the reason, and save.
            </div>
          )}

          <div className="flex flex-wrap gap-1.5 text-[11px]">
            <span className="text-zinc-500 font-medium self-center mr-1">Quick reason</span>
            {[
              'Direct site visit (Omnypark Office)',
              'Lost phone',
              'Damaged phone',
              'Missed punch-out correction',
            ].map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setReason(preset)}
                className="ui-btn-secondary min-h-[28px] px-2.5 py-1 text-[11px]"
              >
                {preset}
              </button>
            ))}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="man-emp" className="block text-xs font-semibold text-zinc-700">
                Employee
              </label>
              <select
                id="man-emp"
                value={employeeId}
                onChange={(e) => setEmployeeId(e.target.value)}
                className="ui-select mt-1.5"
              >
                {employees.map((emp) => (
                  <option key={emp.id} value={emp.id}>
                    {emp.fullName}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="man-site" className="block text-xs font-semibold text-zinc-700">
                Site
              </label>
              <select
                id="man-site"
                value={siteId}
                onChange={(e) => setSiteId(e.target.value)}
                className="ui-select mt-1.5"
              >
                {sites.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="man-from" className="block text-xs font-semibold text-zinc-700">
                From date
              </label>
              <input
                id="man-from"
                type="date"
                required
                value={fromDate}
                onChange={(e) => {
                  setFromDate(e.target.value);
                  if (toDate < e.target.value) setToDate(e.target.value);
                }}
                className="ui-input mt-1.5 font-mono text-xs tabular-nums"
              />
            </div>

            <div>
              <label htmlFor="man-to" className="block text-xs font-semibold text-zinc-700">
                To date (same day or range)
              </label>
              <input
                id="man-to"
                type="date"
                required
                min={fromDate}
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
                className="ui-input mt-1.5 font-mono text-xs tabular-nums"
              />
            </div>

            <div>
              <label htmlFor="man-in" className="block text-xs font-semibold text-zinc-700">
                Punch in (Asia/Dubai)
              </label>
              <input
                id="man-in"
                type="time"
                value={punchInHHMM}
                onChange={(e) => setPunchInHHMM(e.target.value)}
                className="ui-input mt-1.5 font-mono text-xs tabular-nums"
              />
            </div>

            <div>
              <label htmlFor="man-out" className="block text-xs font-semibold text-zinc-700">
                Punch out (Asia/Dubai)
              </label>
              <input
                id="man-out"
                type="time"
                value={punchOutHHMM}
                onChange={(e) => setPunchOutHHMM(e.target.value)}
                className="ui-input mt-1.5 font-mono text-xs tabular-nums"
              />
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="man-status" className="block text-xs font-semibold text-zinc-700">
                Status override (optional — auto-calculated if left blank)
              </label>
              <select
                id="man-status"
                value={statusOverride}
                onChange={(e) => setStatusOverride(e.target.value)}
                className="ui-select mt-1.5"
              >
                <option value="">Auto-calculate from times</option>
                <option value="present">Present</option>
                <option value="late">Late</option>
                <option value="half_day">Half-day</option>
                <option value="absent">Absent</option>
                <option value="missing_punch_out">Missing punch-out</option>
                <option value="leave">Leave</option>
                <option value="holiday">Holiday</option>
              </select>
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="man-reason" className="block text-xs font-semibold text-zinc-700">
                Required reason (saved permanently in audit log)
              </label>
              <input
                id="man-reason"
                type="text"
                required
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Explain why this manual entry is needed…"
                className="ui-input mt-1.5"
              />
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

          <button type="submit" disabled={saving} className="ui-btn-primary min-h-[42px] px-5">
            {saving ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Save className="h-4 w-4" />
            )}
            <span>Save manual attendance</span>
          </button>
        </form>
      )}

      {subTab === 'audit' && (
        <div className="ui-panel">
          <div className="px-6 py-3.5 bg-[#fafaf9] border-b border-zinc-200/80">
            <h3 className="text-sm font-bold text-zinc-950">
              Immutable audit log (read-only)
            </h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="ui-table-head bg-white">
                <tr>
                  <th className="py-3 px-6">Time</th>
                  <th className="py-3 px-4">Actor</th>
                  <th className="py-3 px-4">Action</th>
                  <th className="py-3 px-6">Reason</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {auditLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-[#fafaf9] transition-colors">
                    <td className="py-3 px-6 font-mono text-zinc-600 whitespace-nowrap tabular-nums">
                      {formatDubaiDateTime(log.created_at)}
                    </td>
                    <td className="py-3 px-4 font-mono font-semibold text-zinc-950">
                      {log.actor_username}
                    </td>
                    <td className="py-3 px-4 text-zinc-700">
                      {log.action.replace(/_/g, ' ')}
                    </td>
                    <td className="py-3 px-6 text-zinc-600">{log.reason}</td>
                  </tr>
                ))}
                {auditLogs.length === 0 && (
                  <tr>
                    <td colSpan={4} className="py-12 text-center text-zinc-500">
                      No audit entries yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {subTab === 'attempts' && (
        <div className="ui-panel">
          <div className="px-6 py-3.5 bg-[#fafaf9] border-b border-zinc-200/80">
            <h3 className="text-sm font-bold text-zinc-950">Recent QR scan log</h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="ui-table-head bg-white">
                <tr>
                  <th className="py-3 px-6">Time</th>
                  <th className="py-3 px-4">Employee</th>
                  <th className="py-3 px-4">Site</th>
                  <th className="py-3 px-4">Outcome</th>
                  <th className="py-3 px-6">Details / GPS</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {punchAttempts.map((a) => (
                  <tr key={a.id} className="hover:bg-[#fafaf9] transition-colors">
                    <td className="py-3 px-6 font-mono text-zinc-600 whitespace-nowrap tabular-nums">
                      {formatDubaiDateTime(a.created_at)}
                    </td>
                    <td className="py-3 px-4 font-medium text-zinc-950">
                      {a.employee_id ? empMap[a.employee_id]?.fullName ?? 'Staff' : '—'}
                    </td>
                    <td className="py-3 px-4 text-zinc-700">
                      {a.site_id ? siteMap[a.site_id]?.name ?? 'Site' : '—'}
                    </td>
                    <td
                      className={`py-3 px-4 font-semibold ${
                        a.outcome === 'rejected'
                          ? 'text-red-700'
                          : a.outcome === 'ignored_duplicate'
                            ? 'text-amber-700'
                            : 'text-emerald-700'
                      }`}
                    >
                      {a.outcome.replace(/_/g, ' ')}
                    </td>
                    <td className="py-3 px-6 text-zinc-600 tabular-nums">
                      {a.reason ?? '—'}
                      {a.distance_m != null && ` (${Math.round(a.distance_m)}m away)`}
                      {a.gps_accuracy_m != null && ` · ±${Math.round(a.gps_accuracy_m)}m`}
                    </td>
                  </tr>
                ))}
                {punchAttempts.length === 0 && (
                  <tr>
                    <td colSpan={5} className="py-12 text-center text-zinc-500">
                      No scan attempts recorded yet.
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
