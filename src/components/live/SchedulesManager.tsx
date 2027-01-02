import { useEffect, useState } from 'react';
import { Loader2, Save } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import type { EmployeeRecord, ScheduleRecord, SiteRecord } from '../../types/attendance';

const DAY_NAMES = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
];

interface DraftRow {
  weekday: number;
  isOff: boolean;
  siteId: string;
  shiftStart: string;
  shiftEnd: string;
}

interface SchedulesManagerProps {
  employees: EmployeeRecord[];
  sites: SiteRecord[];
  schedules: ScheduleRecord[];
  isAdmin: boolean;
  onRefresh: () => Promise<void>;
}

export function SchedulesManager({
  employees,
  sites,
  schedules,
  isAdmin,
  onRefresh,
}: SchedulesManagerProps) {
  const [selectedEmpId, setSelectedEmpId] = useState(employees[0]?.id ?? '');
  const [drafts, setDrafts] = useState<DraftRow[]>([]);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );

  const selectedEmp = employees.find((e) => e.id === selectedEmpId) ?? employees[0];

  useEffect(() => {
    if (!selectedEmp) return;
    const rows: DraftRow[] = DAY_NAMES.map((_d, weekday) => {
      const existing = schedules.find(
        (s) => s.employeeId === selectedEmp.id && s.weekday === weekday
      );
      return {
        weekday,
        isOff: existing ? existing.isOff : weekday === 0,
        siteId: existing?.siteId ?? selectedEmp.primarySiteId ?? sites[0]?.id ?? '',
        shiftStart: existing?.shiftStart ? existing.shiftStart.slice(0, 5) : '08:00',
        shiftEnd: existing?.shiftEnd ? existing.shiftEnd.slice(0, 5) : '17:00',
      };
    });
    setDrafts(rows);
    setFeedback(null);
  }, [schedules, selectedEmp, sites]);

  const updateRow = (weekday: number, patch: Partial<DraftRow>) => {
    setDrafts((prev) =>
      prev.map((row) => (row.weekday === weekday ? { ...row, ...patch } : row))
    );
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase || !selectedEmp) return;
    setSaving(true);
    setFeedback(null);

    const payload = drafts.map((d) => ({
      employee_id: selectedEmp.id,
      weekday: d.weekday,
      is_off: d.isOff,
      site_id: d.isOff ? null : d.siteId,
      shift_start: d.isOff ? null : d.shiftStart,
      shift_end: d.isOff ? null : d.shiftEnd,
    }));

    const { error } = await supabase
      .from('schedules')
      .upsert(payload, { onConflict: 'employee_id,weekday' });

    setSaving(false);
    if (error) {
      setFeedback({ type: 'error', text: error.message });
      return;
    }

    setFeedback({
      type: 'success',
      text: `Saved weekly schedule for ${selectedEmp.fullName}.`,
    });
    await onRefresh();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-2xl sm:text-[26px] font-bold tracking-[-0.025em] text-zinc-950">
            Weekly schedules
          </h2>
          <p className="mt-1 text-sm text-zinc-500">
            Configure each employee&apos;s regular shift or weekly off. Overnight shifts
            (e.g. 19:00–07:00) belong to the day they begin.
          </p>
        </div>

        <select
          aria-label="Choose employee schedule"
          value={selectedEmpId}
          onChange={(e) => setSelectedEmpId(e.target.value)}
          className="ui-select sm:w-64 font-medium"
        >
          {employees.map((emp) => (
            <option key={emp.id} value={emp.id}>
              {emp.fullName}
            </option>
          ))}
        </select>
      </div>

      <form onSubmit={handleSave} className="ui-panel">
        <div className="divide-y divide-zinc-100">
          {drafts.map((row) => (
            <div
              key={row.weekday}
              className="grid gap-3 px-6 py-3.5 sm:grid-cols-12 sm:items-center hover:bg-[#fafaf9] transition-colors"
            >
              <div className="sm:col-span-2 font-semibold text-sm text-zinc-950">
                {DAY_NAMES[row.weekday]}
              </div>

              <div className="sm:col-span-2">
                <label className="inline-flex items-center gap-2 text-xs text-zinc-700 cursor-pointer">
                  <input
                    type="checkbox"
                    disabled={!isAdmin}
                    checked={row.isOff}
                    onChange={(e) => updateRow(row.weekday, { isOff: e.target.checked })}
                    className="rounded border-zinc-300 accent-emerald-700"
                  />
                  <span>Weekly off</span>
                </label>
              </div>

              <div className="sm:col-span-4">
                <select
                  aria-label={`${DAY_NAMES[row.weekday]} site`}
                  disabled={!isAdmin || row.isOff}
                  value={row.siteId}
                  onChange={(e) => updateRow(row.weekday, { siteId: e.target.value })}
                  className="ui-input-sm w-full"
                >
                  {sites.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-4 grid grid-cols-2 gap-2">
                <input
                  type="time"
                  aria-label={`${DAY_NAMES[row.weekday]} shift start`}
                  disabled={!isAdmin || row.isOff}
                  value={row.shiftStart}
                  onChange={(e) => updateRow(row.weekday, { shiftStart: e.target.value })}
                  className="ui-input-sm font-mono tabular-nums"
                />
                <input
                  type="time"
                  aria-label={`${DAY_NAMES[row.weekday]} shift end`}
                  disabled={!isAdmin || row.isOff}
                  value={row.shiftEnd}
                  onChange={(e) => updateRow(row.weekday, { shiftEnd: e.target.value })}
                  className="ui-input-sm font-mono tabular-nums"
                />
              </div>
            </div>
          ))}
        </div>

        {isAdmin && (
          <div className="px-6 py-4 border-t border-zinc-200/80 bg-[#fafaf9] flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="text-xs font-medium">
              {feedback && (
                <span
                  className={
                    feedback.type === 'success' ? 'text-emerald-700' : 'text-red-700'
                  }
                >
                  {feedback.text}
                </span>
              )}
            </div>
            <button type="submit" disabled={saving} className="ui-btn-primary px-4">
              {saving ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Save className="h-3.5 w-3.5" />
              )}
              <span>Save schedule</span>
            </button>
          </div>
        )}
      </form>
    </div>
  );
}
