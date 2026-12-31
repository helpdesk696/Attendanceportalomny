import { useState } from 'react';
import { Loader2, Plus, Trash2 } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import type { DbDeploymentRow } from '../../lib/attendanceCalc';
import { supabase } from '../../lib/supabase';
import { formatDubaiDateKey } from '../../lib/time';
import type { EmployeeRecord, SiteRecord } from '../../types/attendance';

interface DeploymentsManagerProps {
  employees: EmployeeRecord[];
  sites: SiteRecord[];
  deployments: DbDeploymentRow[];
  isAdmin: boolean;
  onRefresh: () => Promise<void>;
}

export function DeploymentsManager({
  employees,
  sites,
  deployments,
  isAdmin,
  onRefresh,
}: DeploymentsManagerProps) {
  const { profile } = useAuth();
  const todayKey = formatDubaiDateKey();

  const [employeeId, setEmployeeId] = useState(employees[0]?.id ?? '');
  const [siteId, setSiteId] = useState(sites[0]?.id ?? '');
  const [fromDate, setFromDate] = useState(todayKey);
  const [toDate, setToDate] = useState(todayKey);
  const [shiftStart, setShiftStart] = useState('08:00');
  const [shiftEnd, setShiftEnd] = useState('17:00');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );

  const empMap = Object.fromEntries(employees.map((e) => [e.id, e]));
  const siteMap = Object.fromEntries(sites.map((s) => [s.id, s]));

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase) return;
    setFeedback(null);

    if (!employeeId || !siteId) {
      setFeedback({ type: 'error', text: 'Select both an employee and target site.' });
      return;
    }
    if (toDate < fromDate) {
      setFeedback({ type: 'error', text: 'End date must be on or after the start date.' });
      return;
    }

    setSaving(true);
    const { error } = await supabase.from('deployments').insert({
      employee_id: employeeId,
      site_id: siteId,
      from_date: fromDate,
      to_date: toDate,
      shift_start: shiftStart,
      shift_end: shiftEnd,
      note: note.trim() || null,
      created_by: profile?.id ?? null,
    });
    setSaving(false);

    if (error) {
      setFeedback({ type: 'error', text: error.message });
      return;
    }

    setNote('');
    setFeedback({
      type: 'success',
      text: `Deployment saved! On ${fromDate} to ${toDate}, ${empMap[employeeId]?.fullName ?? 'the employee'}'s phone QR scanner will accept ${siteMap[siteId]?.name ?? 'the target site'}.`,
    });
    await onRefresh();
  };

  const handleDelete = async (id: string) => {
    if (!supabase) return;
    setFeedback(null);
    const { error } = await supabase.from('deployments').delete().eq('id', id);
    if (error) {
      setFeedback({ type: 'error', text: error.message });
      return;
    }
    await onRefresh();
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight text-zinc-950">
          Advance deployments
        </h2>
        <p className="mt-1 text-sm text-zinc-500">
          Assign any employee to another site and shift in advance. On those dates, their
          phone QR scan automatically accepts the deployed site&apos;s QR and GPS radius
          instead of their regular schedule.
        </p>
      </div>

      {isAdmin && (
        <form
          onSubmit={handleAdd}
          className="rounded-xl border border-zinc-200 bg-white p-6 space-y-4"
        >
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label htmlFor="dep-emp" className="block text-xs font-semibold text-zinc-700">
                Employee
              </label>
              <select
                id="dep-emp"
                value={employeeId}
                onChange={(e) => setEmployeeId(e.target.value)}
                className="mt-1.5 h-10 w-full rounded-lg border border-zinc-300 bg-white px-3 text-sm text-zinc-900 focus:border-zinc-900 focus:outline-none"
              >
                {employees.map((emp) => (
                  <option key={emp.id} value={emp.id}>
                    {emp.fullName}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="dep-site" className="block text-xs font-semibold text-zinc-700">
                Deploy to site
              </label>
              <select
                id="dep-site"
                value={siteId}
                onChange={(e) => setSiteId(e.target.value)}
                className="mt-1.5 h-10 w-full rounded-lg border border-zinc-300 bg-white px-3 text-sm text-zinc-900 focus:border-zinc-900 focus:outline-none"
              >
                {sites.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label htmlFor="dep-start" className="block text-xs font-semibold text-zinc-700">
                  Shift start
                </label>
                <input
                  id="dep-start"
                  type="time"
                  required
                  value={shiftStart}
                  onChange={(e) => setShiftStart(e.target.value)}
                  className="mt-1.5 h-10 w-full rounded-lg border border-zinc-300 px-2.5 font-mono text-xs text-zinc-950 focus:border-zinc-900 focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="dep-end" className="block text-xs font-semibold text-zinc-700">
                  Shift end
                </label>
                <input
                  id="dep-end"
                  type="time"
                  required
                  value={shiftEnd}
                  onChange={(e) => setShiftEnd(e.target.value)}
                  className="mt-1.5 h-10 w-full rounded-lg border border-zinc-300 px-2.5 font-mono text-xs text-zinc-950 focus:border-zinc-900 focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label htmlFor="dep-from" className="block text-xs font-semibold text-zinc-700">
                From date
              </label>
              <input
                id="dep-from"
                type="date"
                required
                value={fromDate}
                onChange={(e) => {
                  setFromDate(e.target.value);
                  if (toDate < e.target.value) setToDate(e.target.value);
                }}
                className="mt-1.5 h-10 w-full rounded-lg border border-zinc-300 px-3 font-mono text-xs text-zinc-950 focus:border-zinc-900 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="dep-to" className="block text-xs font-semibold text-zinc-700">
                To date
              </label>
              <input
                id="dep-to"
                type="date"
                required
                min={fromDate}
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
                className="mt-1.5 h-10 w-full rounded-lg border border-zinc-300 px-3 font-mono text-xs text-zinc-950 focus:border-zinc-900 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="dep-note" className="block text-xs font-semibold text-zinc-700">
                Note (optional)
              </label>
              <input
                id="dep-note"
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="e.g. Covering weekend shift"
                className="mt-1.5 h-10 w-full rounded-lg border border-zinc-300 px-3 text-sm text-zinc-950 focus:border-zinc-900 focus:outline-none"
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

          <button
            type="submit"
            disabled={saving}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-emerald-700 px-4 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-60 cursor-pointer"
          >
            {saving ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Plus className="h-3.5 w-3.5" />
            )}
            <span>Schedule deployment</span>
          </button>
        </form>
      )}

      <div className="rounded-xl border border-zinc-200 bg-white overflow-hidden">
        <div className="px-6 py-4 border-b border-zinc-200">
          <h3 className="text-sm font-bold text-zinc-950">
            Scheduled deployments ({deployments.length})
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-zinc-50 text-xs font-semibold text-zinc-500 border-b border-zinc-200">
              <tr>
                <th className="py-3 px-6">Employee</th>
                <th className="py-3 px-4">Target site</th>
                <th className="py-3 px-4">Dates</th>
                <th className="py-3 px-4">Shift</th>
                <th className="py-3 px-4">Note</th>
                {isAdmin && <th className="py-3 px-6 text-right">Remove</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {deployments.map((dep) => (
                <tr key={dep.id} className="hover:bg-zinc-50">
                  <td className="py-3.5 px-6 font-semibold text-zinc-900">
                    {empMap[dep.employee_id]?.fullName ?? 'Employee'}
                  </td>
                  <td className="py-3.5 px-4 text-zinc-700">
                    {siteMap[dep.site_id]?.name ?? 'Site'}
                  </td>
                  <td className="py-3.5 px-4 font-mono text-xs text-zinc-800 whitespace-nowrap">
                    {dep.from_date === dep.to_date
                      ? dep.from_date
                      : `${dep.from_date} → ${dep.to_date}`}
                  </td>
                  <td className="py-3.5 px-4 font-mono text-xs font-semibold text-zinc-900 whitespace-nowrap">
                    {dep.shift_start.slice(0, 5)}–{dep.shift_end.slice(0, 5)}
                  </td>
                  <td className="py-3.5 px-4 text-xs text-zinc-500">{dep.note ?? '—'}</td>
                  {isAdmin && (
                    <td className="py-3.5 px-6 text-right">
                      <button
                        type="button"
                        onClick={() => void handleDelete(dep.id)}
                        aria-label="Delete deployment"
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-200 text-zinc-500 hover:border-red-200 hover:bg-red-50 hover:text-red-700 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </td>
                  )}
                </tr>
              ))}
              {deployments.length === 0 && (
                <tr>
                  <td
                    colSpan={isAdmin ? 6 : 5}
                    className="py-10 px-6 text-center text-sm text-zinc-500"
                  >
                    No advance deployments scheduled yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
