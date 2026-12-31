import { useEffect, useState } from 'react';
import { Loader2, Save } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { supabase } from '../../lib/supabase';

export interface FullSettingsRow {
  timezone: string;
  late_grace_minutes: number;
  early_departure_grace_minutes: number;
  half_day_threshold_percent: number;
  souq_overtime_after_hours: number;
  souq_overtime_max_hours: number;
  cap_worked_at_shift_end: boolean;
  duplicate_scan_seconds: number;
  consecutive_shift_window_hours: number;
  missing_punch_out_hours_after_shift_end: number;
  open_punch_fallback_max_hours: number;
  qr_refresh_seconds: number;
  qr_validity_seconds: number;
  max_gps_accuracy_meters: number;
  default_site_radius_meters: number;
}

interface SettingsEditorProps {
  settings: FullSettingsRow;
  isAdmin: boolean;
  onRefresh: () => Promise<void>;
}

export function SettingsEditor({ settings, isAdmin, onRefresh }: SettingsEditorProps) {
  const { profile } = useAuth();
  const [form, setForm] = useState<FullSettingsRow>(settings);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );

  useEffect(() => {
    setForm(settings);
  }, [settings]);

  const setNum = (key: keyof FullSettingsRow, raw: string) => {
    const val = Number(raw);
    if (Number.isFinite(val)) {
      setForm((prev) => ({ ...prev, [key]: val }));
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase) return;
    setSaving(true);
    setFeedback(null);

    const { error } = await supabase
      .from('settings')
      .update({
        late_grace_minutes: Math.max(0, Math.round(form.late_grace_minutes)),
        early_departure_grace_minutes: Math.max(
          0,
          Math.round(form.early_departure_grace_minutes)
        ),
        half_day_threshold_percent: Math.min(
          100,
          Math.max(1, Math.round(form.half_day_threshold_percent))
        ),
        souq_overtime_after_hours: form.souq_overtime_after_hours,
        souq_overtime_max_hours: form.souq_overtime_max_hours,
        cap_worked_at_shift_end: form.cap_worked_at_shift_end,
        duplicate_scan_seconds: Math.max(0, Math.round(form.duplicate_scan_seconds)),
        consecutive_shift_window_hours: form.consecutive_shift_window_hours,
        missing_punch_out_hours_after_shift_end:
          form.missing_punch_out_hours_after_shift_end,
        open_punch_fallback_max_hours: form.open_punch_fallback_max_hours,
        qr_refresh_seconds: Math.max(10, Math.round(form.qr_refresh_seconds)),
        qr_validity_seconds: Math.max(15, Math.round(form.qr_validity_seconds)),
        max_gps_accuracy_meters: Math.max(10, Math.round(form.max_gps_accuracy_meters)),
        default_site_radius_meters: Math.max(10, Math.round(form.default_site_radius_meters)),
        updated_by: profile?.id ?? null,
      })
      .eq('id', 1);

    setSaving(false);
    if (error) {
      setFeedback({ type: 'error', text: error.message });
      return;
    }

    setFeedback({ type: 'success', text: 'Calculation rules saved to Supabase.' });
    await onRefresh();
  };

  const fields: Array<{
    key: keyof FullSettingsRow;
    label: string;
    step?: string;
  }> = [
    { key: 'late_grace_minutes', label: 'Late grace period (minutes)' },
    { key: 'early_departure_grace_minutes', label: 'Early departure grace (minutes)' },
    { key: 'half_day_threshold_percent', label: 'Half-day threshold (% of shift)' },
    { key: 'souq_overtime_after_hours', label: 'Souq Extra DIP OT starts after (hours)', step: '0.5' },
    { key: 'souq_overtime_max_hours', label: 'Souq Extra DIP max OT per shift (hours)', step: '0.5' },
    { key: 'duplicate_scan_seconds', label: 'Duplicate scan ignore window (seconds)' },
    { key: 'consecutive_shift_window_hours', label: 'Consecutive shift changeover window (hours)', step: '0.5' },
    { key: 'missing_punch_out_hours_after_shift_end', label: 'Missing punch-out cutoff past shift end (hours)', step: '0.5' },
    { key: 'qr_refresh_seconds', label: 'QR refresh interval (seconds)' },
    { key: 'qr_validity_seconds', label: 'QR token validity (seconds)' },
    { key: 'max_gps_accuracy_meters', label: 'Max allowed GPS accuracy (meters)' },
    { key: 'default_site_radius_meters', label: 'Default site radius (meters)' },
  ];

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h2 className="text-2xl font-bold tracking-tight text-zinc-950">
          Rules &amp; settings
        </h2>
        <p className="mt-1 text-sm text-zinc-500">
          Time zone: <strong>{form.timezone}</strong>. Changes apply immediately to future
          QR punches and manual entries.
        </p>
      </div>

      <form
        onSubmit={handleSave}
        className="rounded-xl border border-zinc-200 bg-white divide-y divide-zinc-100 overflow-hidden"
      >
        {fields.map((f) => (
          <div
            key={f.key}
            className="flex flex-col gap-2 px-6 py-3.5 sm:flex-row sm:items-center sm:justify-between"
          >
            <label htmlFor={`set-${f.key}`} className="text-sm text-zinc-700">
              {f.label}
            </label>
            <input
              id={`set-${f.key}`}
              type="number"
              step={f.step ?? '1'}
              disabled={!isAdmin}
              value={String(form[f.key])}
              onChange={(e) => setNum(f.key, e.target.value)}
              className="h-9 w-28 rounded-lg border border-zinc-300 px-3 text-right font-mono text-sm font-semibold text-zinc-950 disabled:bg-zinc-100"
            />
          </div>
        ))}

        <div className="flex items-center justify-between px-6 py-3.5">
          <span className="text-sm text-zinc-700">
            Cap worked hours at scheduled shift start / end
          </span>
          <input
            type="checkbox"
            disabled={!isAdmin}
            checked={form.cap_worked_at_shift_end}
            onChange={(e) =>
              setForm((prev) => ({
                ...prev,
                cap_worked_at_shift_end: e.target.checked,
              }))
            }
            className="h-4 w-4 rounded border-zinc-300"
          />
        </div>

        {isAdmin && (
          <div className="px-6 py-4 bg-zinc-50 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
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
            <button
              type="submit"
              disabled={saving}
              className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg bg-emerald-700 px-4 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-60 cursor-pointer"
            >
              {saving ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Save className="h-3.5 w-3.5" />
              )}
              <span>Save rules</span>
            </button>
          </div>
        )}
      </form>
    </div>
  );
}
