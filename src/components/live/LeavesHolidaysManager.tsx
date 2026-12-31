import { useState } from 'react';
import { Loader2, Plus, Trash2 } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import type { DbHolidayRow, DbLeaveRow } from '../../lib/attendanceCalc';
import { supabase } from '../../lib/supabase';
import { formatDubaiDateKey } from '../../lib/time';
import type { EmployeeRecord, SiteRecord } from '../../types/attendance';

export interface DbLeaveType {
  id: string;
  code: string;
  name: string;
  is_paid: boolean;
}

interface LeavesHolidaysManagerProps {
  employees: EmployeeRecord[];
  sites: SiteRecord[];
  leaveTypes: DbLeaveType[];
  leaves: DbLeaveRow[];
  holidays: DbHolidayRow[];
  isAdmin: boolean;
  onRefresh: () => Promise<void>;
}

export function LeavesHolidaysManager({
  employees,
  sites,
  leaveTypes,
  leaves,
  holidays,
  isAdmin,
  onRefresh,
}: LeavesHolidaysManagerProps) {
  const { profile } = useAuth();
  const todayKey = formatDubaiDateKey();

  // Leave form state
  const [leaveEmpId, setLeaveEmpId] = useState(employees[0]?.id ?? '');
  const [leaveTypeId, setLeaveTypeId] = useState(leaveTypes[0]?.id ?? '');
  const [leaveFrom, setLeaveFrom] = useState(todayKey);
  const [leaveTo, setLeaveTo] = useState(todayKey);
  const [leaveNote, setLeaveNote] = useState('');
  const [savingLeave, setSavingLeave] = useState(false);

  // Holiday form state
  const [holDate, setHolDate] = useState(todayKey);
  const [holName, setHolName] = useState('');
  const [holSiteId, setHolSiteId] = useState('all');
  const [savingHol, setSavingHol] = useState(false);

  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );

  const empMap = Object.fromEntries(employees.map((e) => [e.id, e]));
  const siteMap = Object.fromEntries(sites.map((s) => [s.id, s]));
  const typeMap = Object.fromEntries(leaveTypes.map((t) => [t.id, t]));

  const handleAddLeave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase) return;
    setFeedback(null);
    if (!leaveEmpId || !leaveTypeId) {
      setFeedback({ type: 'error', text: 'Select employee and leave type.' });
      return;
    }
    if (leaveTo < leaveFrom) {
      setFeedback({ type: 'error', text: 'Leave end date must be on or after start date.' });
      return;
    }

    setSavingLeave(true);
    const { error } = await supabase.from('leaves').insert({
      employee_id: leaveEmpId,
      leave_type_id: leaveTypeId,
      from_date: leaveFrom,
      to_date: leaveTo,
      note: leaveNote.trim() || null,
      created_by: profile?.id ?? null,
    });
    setSavingLeave(false);
    if (error) {
      setFeedback({ type: 'error', text: error.message });
      return;
    }
    setLeaveNote('');
    setFeedback({ type: 'success', text: 'Leave entry added.' });
    await onRefresh();
  };

  const handleDeleteLeave = async (id: string) => {
    if (!supabase) return;
    await supabase.from('leaves').delete().eq('id', id);
    await onRefresh();
  };

  const handleAddHoliday = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase) return;
    setFeedback(null);
    if (holName.trim().length < 2) {
      setFeedback({ type: 'error', text: 'Enter the public holiday name.' });
      return;
    }

    setSavingHol(true);
    const { error } = await supabase.from('holidays').insert({
      holiday_date: holDate,
      name: holName.trim(),
      site_id: holSiteId === 'all' ? null : holSiteId,
      created_by: profile?.id ?? null,
    });
    setSavingHol(false);
    if (error) {
      setFeedback({ type: 'error', text: error.message });
      return;
    }
    setHolName('');
    setFeedback({ type: 'success', text: 'Public holiday added.' });
    await onRefresh();
  };

  const handleDeleteHoliday = async (id: string) => {
    if (!supabase) return;
    await supabase.from('holidays').delete().eq('id', id);
    await onRefresh();
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight text-zinc-950">
          Leaves &amp; public holidays
        </h2>
        <p className="mt-1 text-sm text-zinc-500">
          Add approved employee leaves and manually enter UAE public holidays (for all sites
          or a specific site).
        </p>
      </div>

      {feedback && (
        <div
          className={`rounded-xl border px-4 py-3 text-xs font-medium ${
            feedback.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : 'border-red-200 bg-red-50 text-red-800'
          }`}
        >
          {feedback.text}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Leaves */}
        <section className="space-y-4">
          <h3 className="text-sm font-bold text-zinc-950">Employee leaves</h3>
          {isAdmin && (
            <form
              onSubmit={handleAddLeave}
              className="rounded-xl border border-zinc-200 bg-white p-5 space-y-3"
            >
              <div className="grid gap-3 sm:grid-cols-2">
                <select
                  aria-label="Leave employee"
                  value={leaveEmpId}
                  onChange={(e) => setLeaveEmpId(e.target.value)}
                  className="h-10 rounded-lg border border-zinc-300 bg-white px-3 text-xs text-zinc-900"
                >
                  {employees.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.fullName}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Leave type"
                  value={leaveTypeId}
                  onChange={(e) => setLeaveTypeId(e.target.value)}
                  className="h-10 rounded-lg border border-zinc-300 bg-white px-3 text-xs text-zinc-900"
                >
                  {leaveTypes.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name} ({t.is_paid ? 'Paid' : 'Unpaid'})
                    </option>
                  ))}
                </select>
                <input
                  type="date"
                  aria-label="Leave from date"
                  value={leaveFrom}
                  onChange={(e) => {
                    setLeaveFrom(e.target.value);
                    if (leaveTo < e.target.value) setLeaveTo(e.target.value);
                  }}
                  className="h-10 rounded-lg border border-zinc-300 px-3 font-mono text-xs text-zinc-950"
                />
                <input
                  type="date"
                  aria-label="Leave to date"
                  min={leaveFrom}
                  value={leaveTo}
                  onChange={(e) => setLeaveTo(e.target.value)}
                  className="h-10 rounded-lg border border-zinc-300 px-3 font-mono text-xs text-zinc-950"
                />
              </div>
              <input
                type="text"
                value={leaveNote}
                onChange={(e) => setLeaveNote(e.target.value)}
                placeholder="Note (optional)"
                className="h-10 w-full rounded-lg border border-zinc-300 px-3 text-xs text-zinc-950"
              />
              <button
                type="submit"
                disabled={savingLeave}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-zinc-900 px-4 text-xs font-semibold text-white hover:bg-zinc-800 disabled:opacity-60 cursor-pointer"
              >
                {savingLeave ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Plus className="h-3.5 w-3.5" />
                )}
                <span>Add leave</span>
              </button>
            </form>
          )}

          <div className="rounded-xl border border-zinc-200 bg-white divide-y divide-zinc-100 overflow-hidden">
            {leaves.map((l) => (
              <div
                key={l.id}
                className="px-5 py-3.5 flex items-center justify-between gap-3 text-xs"
              >
                <div>
                  <p className="font-semibold text-zinc-900">
                    {empMap[l.employee_id]?.fullName ?? 'Employee'} ·{' '}
                    <span className="font-normal text-zinc-600">
                      {typeMap[l.leave_type_id]?.name ?? 'Leave'}
                    </span>
                  </p>
                  <p className="font-mono text-zinc-500 mt-0.5">
                    {l.from_date === l.to_date ? l.from_date : `${l.from_date} → ${l.to_date}`}
                    {l.note ? ` · ${l.note}` : ''}
                  </p>
                </div>
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => void handleDeleteLeave(l.id)}
                    aria-label="Delete leave"
                    className="p-1.5 rounded-lg text-zinc-400 hover:bg-red-50 hover:text-red-700 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            ))}
            {leaves.length === 0 && (
              <p className="px-5 py-8 text-center text-xs text-zinc-500">
                No leaves recorded yet.
              </p>
            )}
          </div>
        </section>

        {/* Public holidays */}
        <section className="space-y-4">
          <h3 className="text-sm font-bold text-zinc-950">Public holidays (manual)</h3>
          {isAdmin && (
            <form
              onSubmit={handleAddHoliday}
              className="rounded-xl border border-zinc-200 bg-white p-5 space-y-3"
            >
              <div className="grid gap-3 sm:grid-cols-2">
                <input
                  type="date"
                  aria-label="Holiday date"
                  value={holDate}
                  onChange={(e) => setHolDate(e.target.value)}
                  className="h-10 rounded-lg border border-zinc-300 px-3 font-mono text-xs text-zinc-950"
                />
                <select
                  aria-label="Holiday site scope"
                  value={holSiteId}
                  onChange={(e) => setHolSiteId(e.target.value)}
                  className="h-10 rounded-lg border border-zinc-300 bg-white px-3 text-xs text-zinc-900"
                >
                  <option value="all">All sites</option>
                  {sites.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} only
                    </option>
                  ))}
                </select>
              </div>
              <input
                type="text"
                required
                value={holName}
                onChange={(e) => setHolName(e.target.value)}
                placeholder="Holiday name (e.g. UAE National Day)"
                className="h-10 w-full rounded-lg border border-zinc-300 px-3 text-xs text-zinc-950"
              />
              <button
                type="submit"
                disabled={savingHol}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-zinc-900 px-4 text-xs font-semibold text-white hover:bg-zinc-800 disabled:opacity-60 cursor-pointer"
              >
                {savingHol ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Plus className="h-3.5 w-3.5" />
                )}
                <span>Add holiday</span>
              </button>
            </form>
          )}

          <div className="rounded-xl border border-zinc-200 bg-white divide-y divide-zinc-100 overflow-hidden">
            {holidays.map((h) => (
              <div
                key={h.id}
                className="px-5 py-3.5 flex items-center justify-between gap-3 text-xs"
              >
                <div>
                  <p className="font-semibold text-zinc-900">{h.name}</p>
                  <p className="font-mono text-zinc-500 mt-0.5">
                    {h.holiday_date} · {h.site_id ? siteMap[h.site_id]?.name : 'All sites'}
                  </p>
                </div>
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => void handleDeleteHoliday(h.id)}
                    aria-label="Delete holiday"
                    className="p-1.5 rounded-lg text-zinc-400 hover:bg-red-50 hover:text-red-700 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            ))}
            {holidays.length === 0 && (
              <p className="px-5 py-8 text-center text-xs text-zinc-500">
                No public holidays added yet.
              </p>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
