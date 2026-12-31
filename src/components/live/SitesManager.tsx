import { useMemo, useState } from 'react';
import { Calendar, ChevronRight, Loader2, MapPin, Navigation, Plus, Save, X } from 'lucide-react';
import {
  STATUS_LABELS,
  addDays,
  formatDubaiTime,
  formatMinutes,
  resolveEmployeeDay,
  statusColorClass,
  type DbAttendanceRow,
  type DbDeploymentRow,
  type DbHolidayRow,
  type DbLeaveRow,
  type DbLeaveTypeRef,
} from '../../lib/attendanceCalc';
import { supabase } from '../../lib/supabase';
import { formatDubaiDateKey } from '../../lib/time';
import type { EmployeeRecord, ScheduleRecord, SiteRecord } from '../../types/attendance';

interface SitesManagerProps {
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
  onRefresh: () => Promise<void>;
}

function slugify(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

export function SitesManager({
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
  onRefresh,
}: SitesManagerProps) {
  const todayKey = formatDubaiDateKey();
  const [selectedSiteId, setSelectedSiteId] = useState<string>(sites[0]?.id ?? '');
  const [rosterDate, setRosterDate] = useState<string>(todayKey);
  const [editing, setEditing] = useState<SiteRecord | null>(null);
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');
  const [latitude, setLatitude] = useState('');
  const [longitude, setLongitude] = useState('');
  const [radiusMeters, setRadiusMeters] = useState('100');
  const [overtimeEnabled, setOvertimeEnabled] = useState(false);
  const [isManualAllowed, setIsManualAllowed] = useState(false);
  const [isActive, setIsActive] = useState(true);
  const [locating, setLocating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );

  const siteById = useMemo(() => {
    const map: Record<string, SiteRecord> = {};
    for (const s of sites) map[s.id] = s;
    return map;
  }, [sites]);

  const resolvedAllForDate = useMemo(() => {
    return employees
      .filter((e) => e.isActive)
      .map((emp) =>
        resolveEmployeeDay({
          employee: emp,
          dateKey: rosterDate,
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
    rosterDate,
    schedules,
    siteById,
    todayKey,
  ]);

  const activeSiteId =
    sites.find((s) => s.id === selectedSiteId)?.id ?? sites[0]?.id ?? '';
  const selectedSite = sites.find((s) => s.id === activeSiteId) ?? null;
  const selectedSiteRows = resolvedAllForDate.filter((r) => r.siteId === activeSiteId);
  const isToday = rosterDate === todayKey;

  const openEdit = (site: SiteRecord) => {
    setMessage(null);
    setCreating(false);
    setEditing(site);
    setName(site.name);
    setLatitude(site.latitude != null ? String(site.latitude) : '');
    setLongitude(site.longitude != null ? String(site.longitude) : '');
    setRadiusMeters(String(site.radiusMeters));
    setOvertimeEnabled(site.overtimeEnabled);
    setIsManualAllowed(site.isManualAllowed);
    setIsActive(site.isActive);
  };

  const openCreate = () => {
    setMessage(null);
    setEditing(null);
    setCreating(true);
    setName('');
    setLatitude('');
    setLongitude('');
    setRadiusMeters('100');
    setOvertimeEnabled(false);
    setIsManualAllowed(false);
    setIsActive(true);
  };

  const closeModal = () => {
    setEditing(null);
    setCreating(false);
  };

  const useCurrentLocation = () => {
    if (!navigator.geolocation) {
      setMessage({ type: 'error', text: 'GPS is not available on this device.' });
      return;
    }
    setLocating(true);
    setMessage(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLatitude(pos.coords.latitude.toFixed(6));
        setLongitude(pos.coords.longitude.toFixed(6));
        setLocating(false);
        setMessage({
          type: 'success',
          text: `Captured location (accuracy ~${Math.round(pos.coords.accuracy)} m). Click Save site to apply.`,
        });
      },
      () => {
        setLocating(false);
        setMessage({
          type: 'error',
          text: 'Could not read GPS location. Allow location permission in your browser and try again.',
        });
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
    );
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase) return;
    setMessage(null);

    const trimmedName = name.trim();
    if (trimmedName.length < 2) {
      setMessage({ type: 'error', text: 'Site name is required.' });
      return;
    }

    const latVal = latitude.trim() === '' ? null : Number(latitude);
    const lngVal = longitude.trim() === '' ? null : Number(longitude);
    const radVal = Math.round(Number(radiusMeters));

    if (latVal !== null && (!Number.isFinite(latVal) || latVal < -90 || latVal > 90)) {
      setMessage({ type: 'error', text: 'Latitude must be between -90 and 90.' });
      return;
    }
    if (lngVal !== null && (!Number.isFinite(lngVal) || lngVal < -180 || lngVal > 180)) {
      setMessage({ type: 'error', text: 'Longitude must be between -180 and 180.' });
      return;
    }
    if (!Number.isFinite(radVal) || radVal < 10 || radVal > 10000) {
      setMessage({ type: 'error', text: 'Radius must be between 10 and 10,000 meters.' });
      return;
    }

    setSaving(true);
    if (creating) {
      const { error } = await supabase.from('sites').insert({
        slug: slugify(trimmedName),
        name: trimmedName,
        latitude: latVal,
        longitude: lngVal,
        radius_meters: radVal,
        overtime_enabled: overtimeEnabled,
        is_manual_allowed: isManualAllowed,
        is_active: isActive,
      });
      setSaving(false);
      if (error) {
        setMessage({ type: 'error', text: error.message });
        return;
      }
      closeModal();
      setMessage({ type: 'success', text: `Added site "${trimmedName}".` });
      await onRefresh();
    } else if (editing) {
      const { error } = await supabase
        .from('sites')
        .update({
          name: trimmedName,
          latitude: latVal,
          longitude: lngVal,
          radius_meters: radVal,
          overtime_enabled: overtimeEnabled,
          is_manual_allowed: isManualAllowed,
          is_active: isActive,
        })
        .eq('id', editing.id);
      setSaving(false);
      if (error) {
        setMessage({ type: 'error', text: error.message });
        return;
      }
      closeModal();
      setMessage({ type: 'success', text: `Saved GPS and settings for "${trimmedName}".` });
      await onRefresh();
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-zinc-950">Sites &amp; GPS</h2>
          <p className="mt-1 text-sm text-zinc-500">
            Save each site&apos;s GPS coordinates and allowed punch radius. Employees must be
            inside this radius when scanning the branch QR.
          </p>
        </div>
        {isAdmin && (
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-800 cursor-pointer shrink-0"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Add site</span>
          </button>
        )}
      </div>

      {message && !editing && !creating && (
        <div
          className={`rounded-xl border px-4 py-3 text-xs font-medium ${
            message.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : 'border-red-200 bg-red-50 text-red-800'
          }`}
        >
          {message.text}
        </div>
      )}

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-xs font-medium text-zinc-500">
          Click any site row to see its employees, active punches, late arrivals, and overtime.
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setRosterDate(todayKey)}
            className={`min-h-[34px] rounded-lg px-3 text-xs font-semibold border cursor-pointer ${
              isToday
                ? 'bg-zinc-900 text-white border-zinc-900'
                : 'bg-white text-zinc-700 border-zinc-200 hover:bg-zinc-50'
            }`}
          >
            Today
          </button>
          <button
            type="button"
            onClick={() => setRosterDate(addDays(todayKey, -1))}
            className={`min-h-[34px] rounded-lg px-3 text-xs font-semibold border cursor-pointer ${
              rosterDate === addDays(todayKey, -1)
                ? 'bg-zinc-900 text-white border-zinc-900'
                : 'bg-white text-zinc-700 border-zinc-200 hover:bg-zinc-50'
            }`}
          >
            Yesterday
          </button>
          <div className="relative flex items-center">
            <Calendar
              className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-zinc-400"
              aria-hidden="true"
            />
            <input
              type="date"
              aria-label="Filter site history date"
              max={todayKey}
              value={rosterDate}
              onChange={(e) => {
                if (e.target.value) setRosterDate(e.target.value);
              }}
              className="h-[34px] rounded-lg border border-zinc-200 bg-white pl-8 pr-2.5 font-mono text-xs font-semibold text-zinc-800 focus:border-zinc-900 focus:outline-none"
            />
          </div>
        </div>
      </div>

      <div className="rounded-xl border border-zinc-200 bg-white overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-zinc-50 text-xs font-semibold text-zinc-500 border-b border-zinc-200">
              <tr>
                <th className="py-3 px-6">Site name</th>
                <th className="py-3 px-4">Active / Late / OT</th>
                <th className="py-3 px-4">GPS location</th>
                <th className="py-3 px-4 text-right">Radius</th>
                <th className="py-3 px-4">Policy</th>
                {isAdmin && <th className="py-3 px-6 text-right">Edit</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {sites.map((site) => {
                const siteRows = resolvedAllForDate.filter((r) => r.siteId === site.id);
                const activeCount = siteRows.filter((r) =>
                  Boolean(r.punchInAt && !r.punchOutAt)
                ).length;
                const workedCount = siteRows.filter((r) =>
                  ['present', 'late', 'half_day'].includes(r.status)
                ).length;
                const lateCount = siteRows.filter((r) => r.isLate).length;
                const absentCount = siteRows.filter((r) =>
                  ['absent', 'missing_punch_out'].includes(r.status)
                ).length;
                const sickCount = siteRows.filter(
                  (r) => r.status === 'leave' && r.leaveTypeCode === 'sick'
                ).length;
                const annualCount = siteRows.filter(
                  (r) => r.status === 'leave' && r.leaveTypeCode === 'annual'
                ).length;
                const otMin = siteRows.reduce((s, r) => s + r.overtimeMinutes, 0);
                const selected = site.id === activeSiteId;

                return (
                  <tr
                    key={site.id}
                    onClick={() => setSelectedSiteId(site.id)}
                    className={`cursor-pointer transition-colors ${
                      selected ? 'bg-zinc-50' : 'hover:bg-zinc-50'
                    }`}
                  >
                    <td className="py-3.5 px-6 font-semibold text-zinc-900">
                      {site.name}
                      {!site.isActive && (
                        <span className="ml-2 text-xs font-medium text-zinc-400">
                          (Inactive)
                        </span>
                      )}
                      <span className="block text-[11px] font-normal text-zinc-500">
                        {siteRows.length} staff on {rosterDate}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-xs tabular-nums">
                      <div className="whitespace-nowrap">
                        <span className="font-semibold text-emerald-700">
                          {isToday ? `${activeCount} active` : `${workedCount} worked`}
                        </span>
                        <span className="mx-1.5 text-zinc-300">·</span>
                        <span
                          className={
                            lateCount > 0 ? 'font-semibold text-amber-700' : 'text-zinc-500'
                          }
                        >
                          {lateCount} late
                        </span>
                        {otMin > 0 && (
                          <>
                            <span className="mx-1.5 text-zinc-300">·</span>
                            <span className="font-semibold text-zinc-900">
                              OT {formatMinutes(otMin)}
                            </span>
                          </>
                        )}
                      </div>
                      {(absentCount > 0 || sickCount > 0 || annualCount > 0) && (
                        <div className="mt-0.5 text-[11px] text-zinc-500 whitespace-nowrap">
                          {absentCount > 0 && (
                            <span className="font-semibold text-red-700 mr-2">
                              {absentCount} absent
                            </span>
                          )}
                          {sickCount > 0 && (
                            <span className="mr-2">{sickCount} sick</span>
                          )}
                          {annualCount > 0 && <span>{annualCount} annual</span>}
                        </div>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-xs">
                      {site.latitude != null && site.longitude != null ? (
                        <span className="inline-flex items-center gap-1.5 font-mono text-zinc-800">
                          <MapPin className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                          {site.latitude.toFixed(5)}, {site.longitude.toFixed(5)}
                        </span>
                      ) : (
                        <span className="font-semibold text-amber-700">GPS needed</span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono font-semibold text-zinc-900 tabular-nums">
                      {site.radiusMeters} m
                    </td>
                    <td className="py-3.5 px-4 text-xs text-zinc-600">
                      {site.overtimeEnabled
                        ? 'OT above 10h (max 2h)'
                        : site.isManualAllowed
                          ? 'QR + manual visits'
                          : 'Standard QR + GPS'}
                    </td>
                    {isAdmin && (
                      <td
                        className="py-3.5 px-6 text-right"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={() => openEdit(site)}
                          className="rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-semibold text-zinc-800 hover:bg-zinc-900 hover:text-white hover:border-zinc-900 transition-colors cursor-pointer"
                        >
                          Set GPS / edit
                        </button>
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {selectedSite && (
        <section className="rounded-xl border border-zinc-200 bg-white overflow-hidden">
          <div className="px-6 py-4 bg-zinc-50 border-b border-zinc-200 flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
            <h3 className="text-sm font-bold text-zinc-950">
              {selectedSite.name} — Employees on{' '}
              <span className="font-mono">{rosterDate}</span> ({selectedSiteRows.length})
            </h3>
            <span className="text-xs text-zinc-500">
              {isToday ? 'Live status (Asia/Dubai)' : 'Historical record (Asia/Dubai)'}
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-white text-zinc-500 font-semibold border-b border-zinc-100">
                <tr>
                  <th className="py-2.5 px-6">Employee</th>
                  <th className="py-2.5 px-4">Shift</th>
                  <th className="py-2.5 px-4">In / Out</th>
                  <th className="py-2.5 px-4 text-right">Worked / OT</th>
                  <th className="py-2.5 px-4">Status</th>
                  <th className="py-2.5 px-6 text-right">History</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {selectedSiteRows.map((row) => (
                  <tr key={row.employee.id} className="hover:bg-zinc-50">
                    <td className="py-3 px-6 font-semibold text-zinc-900">
                      {row.employee.fullName}
                      {row.source === 'deployment' && (
                        <span className="ml-1.5 text-[11px] font-semibold text-emerald-700">
                          (Deployed)
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 font-mono text-zinc-600 tabular-nums">
                      {row.shiftLabel}
                    </td>
                    <td className="py-3 px-4 font-mono text-zinc-800 tabular-nums whitespace-nowrap">
                      {formatDubaiTime(row.punchInAt)} / {formatDubaiTime(row.punchOutAt)}
                      {row.punchInAt && !row.punchOutAt && isToday && (
                        <span className="block font-sans text-[11px] font-semibold text-emerald-700">
                          Active now
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-zinc-900 tabular-nums whitespace-nowrap">
                      {row.workedMinutes > 0 ? formatMinutes(row.workedMinutes) : '—'}
                      {row.overtimeMinutes > 0 && (
                        <span className="block text-[11px] font-semibold text-emerald-700">
                          +{formatMinutes(row.overtimeMinutes)} OT
                        </span>
                      )}
                    </td>
                    <td className={`py-3 px-4 font-semibold ${statusColorClass(row.status)}`}>
                      {row.status === 'leave' && row.leaveTypeName
                        ? row.leaveTypeName
                        : STATUS_LABELS[row.status]}
                      {row.isManual ? ' · Manual' : ''}
                    </td>
                    <td className="py-3 px-6 text-right">
                      <button
                        type="button"
                        onClick={() => onOpenEmployeeDetails(row.employee.id)}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:text-emerald-800 cursor-pointer"
                      >
                        <span>View</span>
                        <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </td>
                  </tr>
                ))}
                {selectedSiteRows.length === 0 && (
                  <tr>
                    <td colSpan={6} className="py-8 px-6 text-center text-zinc-500">
                      No employees assigned or punched at {selectedSite.name} on {rosterDate}.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {(editing || creating) && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/40 p-4">
          <div className="w-full max-w-md rounded-2xl border border-zinc-200 bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between gap-4">
              <h3 className="text-lg font-bold text-zinc-950">
                {creating ? 'Add new site' : `Edit ${editing?.name}`}
              </h3>
              <button
                type="button"
                onClick={closeModal}
                aria-label="Close dialog"
                className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-900 cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleSave} className="mt-5 space-y-4">
              <div>
                <label htmlFor="site-name" className="block text-xs font-semibold text-zinc-700">
                  Site name
                </label>
                <input
                  id="site-name"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="mt-1.5 block h-10 w-full rounded-lg border border-zinc-300 px-3 text-sm text-zinc-950 focus:border-zinc-900 focus:outline-none"
                />
              </div>

              <div className="rounded-xl bg-zinc-50 border border-zinc-200 p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-zinc-800">GPS coordinates</span>
                  <button
                    type="button"
                    onClick={useCurrentLocation}
                    disabled={locating}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-900 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-zinc-800 disabled:opacity-60 cursor-pointer"
                  >
                    {locating ? (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    ) : (
                      <Navigation className="h-3 w-3" />
                    )}
                    <span>Use my current location</span>
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="site-lat" className="block text-[11px] text-zinc-600">
                      Latitude
                    </label>
                    <input
                      id="site-lat"
                      type="text"
                      value={latitude}
                      onChange={(e) => setLatitude(e.target.value)}
                      placeholder="25.000000"
                      className="mt-1 block h-9 w-full rounded-lg border border-zinc-300 bg-white px-2.5 font-mono text-xs text-zinc-950 focus:border-zinc-900 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label htmlFor="site-lng" className="block text-[11px] text-zinc-600">
                      Longitude
                    </label>
                    <input
                      id="site-lng"
                      type="text"
                      value={longitude}
                      onChange={(e) => setLongitude(e.target.value)}
                      placeholder="55.000000"
                      className="mt-1 block h-9 w-full rounded-lg border border-zinc-300 bg-white px-2.5 font-mono text-xs text-zinc-950 focus:border-zinc-900 focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              <div>
                <label
                  htmlFor="site-radius"
                  className="block text-xs font-semibold text-zinc-700"
                >
                  Allowed GPS radius (meters)
                </label>
                <input
                  id="site-radius"
                  type="number"
                  min={10}
                  max={10000}
                  value={radiusMeters}
                  onChange={(e) => setRadiusMeters(e.target.value)}
                  className="mt-1.5 block h-10 w-full rounded-lg border border-zinc-300 px-3 font-mono text-sm text-zinc-950 focus:border-zinc-900 focus:outline-none"
                />
              </div>

              <div className="space-y-2 text-xs text-zinc-700">
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={overtimeEnabled}
                    onChange={(e) => setOvertimeEnabled(e.target.checked)}
                    className="rounded border-zinc-300"
                  />
                  <span>Enable overtime above 10h (max 2h)</span>
                </label>
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={isManualAllowed}
                    onChange={(e) => setIsManualAllowed(e.target.checked)}
                    className="rounded border-zinc-300"
                  />
                  <span>Office mode (frequent Admin manual visits)</span>
                </label>
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={isActive}
                    onChange={(e) => setIsActive(e.target.checked)}
                    className="rounded border-zinc-300"
                  />
                  <span>Site active</span>
                </label>
              </div>

              {message && (
                <div
                  className={`rounded-lg border px-3 py-2 text-xs ${
                    message.type === 'success'
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                      : 'border-red-200 bg-red-50 text-red-800'
                  }`}
                >
                  {message.text}
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={closeModal}
                  className="min-h-[38px] rounded-lg border border-zinc-200 px-4 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-emerald-700 px-4 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-60 cursor-pointer"
                >
                  {saving ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Save className="h-3.5 w-3.5" />
                  )}
                  <span>Save site</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
