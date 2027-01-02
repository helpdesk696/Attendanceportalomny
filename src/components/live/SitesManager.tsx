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
import { getSiteColor, sortSitesByDisplayOrder } from '../../lib/siteColors';
import { supabase } from '../../lib/supabase';
import { formatDubaiDateKey } from '../../lib/time';
import type { EmployeeRecord, ScheduleRecord, SiteRecord } from '../../types/attendance';
import { SiteBadge } from '../common/SiteBadge';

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

function getPolicyLabel(site: SiteRecord, isAdmin: boolean): string {
  if (site.overtimeEnabled) return 'OT above 10h (max 2h)';
  if (site.isManualAllowed) return isAdmin ? 'QR + manual visits' : 'Manual visits enabled';
  return isAdmin ? 'Standard QR + GPS' : 'Standard shift';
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
  const orderedSites = useMemo(() => sortSitesByDisplayOrder(sites), [sites]);
  const [selectedSiteId, setSelectedSiteId] = useState<string>(orderedSites[0]?.id ?? '');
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

  const siteSummaries = useMemo(() => {
    return orderedSites.map((site) => {
      const rows = resolvedAllForDate.filter((r) => r.siteId === site.id);
      const activeCount = rows.filter((r) => Boolean(r.punchInAt && !r.punchOutAt)).length;
      const workedCount = rows.filter((r) =>
        ['present', 'late', 'half_day'].includes(r.status)
      ).length;
      const lateCount = rows.filter((r) => r.isLate).length;
      const absentCount = rows.filter((r) =>
        ['absent', 'missing_punch_out'].includes(r.status)
      ).length;
      const sickCount = rows.filter(
        (r) => r.status === 'leave' && r.leaveTypeCode === 'sick'
      ).length;
      const annualCount = rows.filter(
        (r) => r.status === 'leave' && r.leaveTypeCode === 'annual'
      ).length;
      const otMin = rows.reduce((s, r) => s + r.overtimeMinutes, 0);
      return {
        site,
        rows,
        activeCount,
        workedCount,
        lateCount,
        absentCount,
        sickCount,
        annualCount,
        otMin,
        color: getSiteColor(site),
      };
    });
  }, [orderedSites, resolvedAllForDate]);

  const activeSiteId =
    orderedSites.find((s) => s.id === selectedSiteId)?.id ?? orderedSites[0]?.id ?? '';
  const selectedSite = orderedSites.find((s) => s.id === activeSiteId) ?? null;
  const selectedSiteColor = getSiteColor(selectedSite);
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
          <h2 className="text-2xl sm:text-[26px] font-bold tracking-[-0.025em] text-zinc-950">
            {isAdmin ? 'Sites & GPS' : 'Sites'}
          </h2>
          <p className="mt-1 text-sm text-zinc-500">
            {isAdmin
              ? 'Manage site coordinates, allowed punch radius, and live or past employee rosters.'
              : 'Site overview, daily attendance totals, shift policies, and employee rosters.'}
          </p>
        </div>
        {isAdmin && (
          <button
            type="button"
            onClick={openCreate}
            className="ui-btn-primary shrink-0"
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
          Select a site to inspect its assigned employees, active punches, late arrivals, leave, and overtime.
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <div className="ui-segmented">
            <button
              type="button"
              onClick={() => setRosterDate(todayKey)}
              className={`ui-segmented-btn ${
                isToday ? 'ui-segmented-active' : 'ui-segmented-idle'
              }`}
            >
              Today
            </button>
            <button
              type="button"
              onClick={() => setRosterDate(addDays(todayKey, -1))}
              className={`ui-segmented-btn ${
                rosterDate === addDays(todayKey, -1)
                  ? 'ui-segmented-active'
                  : 'ui-segmented-idle'
              }`}
            >
              Yesterday
            </button>
          </div>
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
              className="ui-input-sm pl-8 pr-2.5 num-strong text-xs text-zinc-900"
            />
          </div>
        </div>
      </div>

      {/* Executive two-column color-coded site selector boxes (HR & Admin) */}
      <div className="grid grid-cols-2 gap-3.5 sm:gap-4 items-stretch">
        {siteSummaries.map((item) => {
          const { site, rows, activeCount, workedCount, lateCount, absentCount, sickCount, annualCount, otMin, color } = item;
          const selected = site.id === activeSiteId;

          return (
            <button
              key={site.id}
              type="button"
              onClick={() => setSelectedSiteId(site.id)}
              className={`group h-full text-center rounded-xl border bg-white overflow-hidden transition-[border-color,background-color] duration-150 cursor-pointer flex flex-col ${
                selected
                  ? 'border-zinc-950 ring-1 ring-zinc-950/10'
                  : 'border-zinc-200/90 hover:border-zinc-400'
              }`}
            >
              <div className={`h-[3px] w-full shrink-0 ${color.bar}`} aria-hidden="true" />
              <div className={`p-4 sm:p-5 flex-1 flex flex-col items-center justify-between gap-3 ${selected ? color.rowTint : ''}`}>
                <div className="flex flex-col items-center gap-1.5 w-full">
                  <div className="inline-flex flex-wrap items-center justify-center gap-2 max-w-full">
                    <span
                      aria-hidden="true"
                      className={`h-2.5 w-2.5 rounded-full shrink-0 ${color.dot}`}
                    />
                    <span className="text-base sm:text-lg font-bold tracking-[-0.02em] text-zinc-950 truncate">
                      {site.name}
                    </span>
                    <span
                      className={`inline-flex items-center justify-center rounded-full border min-w-[30px] h-[25px] px-2.5 num-strong text-xs leading-none ${color.softBg} ${color.softText} ${color.softBorder}`}
                      title={`${rows.length} staff`}
                    >
                      {rows.length}
                    </span>
                  </div>
                  <p className="text-[11px] text-zinc-500">
                    {site.isActive ? getPolicyLabel(site, isAdmin) : 'Inactive'}
                  </p>
                </div>

                <div className="w-full py-3 border-y border-zinc-200/70 flex flex-col items-center justify-center gap-1.5">
                  <span className={`num-kpi text-[34px] sm:text-[38px] ${color.softText}`}>
                    {isToday ? activeCount : workedCount}
                  </span>
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200/90 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800">
                    <span
                      aria-hidden="true"
                      className={`h-1.5 w-1.5 rounded-full ${
                        (isToday ? activeCount : workedCount) > 0
                          ? 'bg-emerald-500'
                          : 'bg-emerald-400/70'
                      }`}
                    />
                    {isToday ? 'Active now' : 'Worked shifts'}
                  </span>
                  {otMin > 0 && (
                    <span className="inline-flex items-center rounded-full border border-violet-200/90 bg-violet-50 px-2.5 py-0.5 num-strong text-[11px] text-violet-800 mt-0.5">
                      +{formatMinutes(otMin)} OT
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-center gap-1.5 text-[11px] num-strong">
                  <span
                    className={`inline-flex items-center rounded-full border px-2 py-0.5 ${
                      lateCount > 0
                        ? 'border-amber-200/90 bg-amber-50 text-amber-800'
                        : 'border-zinc-200/80 bg-zinc-50 text-zinc-500 font-medium'
                    }`}
                  >
                    {lateCount} late
                  </span>
                  <span
                    className={`inline-flex items-center rounded-full border px-2 py-0.5 ${
                      absentCount > 0
                        ? 'border-rose-200/90 bg-rose-50 text-rose-800'
                        : 'border-zinc-200/80 bg-zinc-50 text-zinc-500 font-medium'
                    }`}
                  >
                    {absentCount} absent
                  </span>
                  {(sickCount > 0 || annualCount > 0) && (
                    <span className="inline-flex items-center rounded-full border border-sky-200/90 bg-sky-50 px-2 py-0.5 text-sky-800">
                      {sickCount}S · {annualCount}A
                    </span>
                  )}
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Admin-only GPS configuration table */}
      {isAdmin && (
        <div className="ui-panel">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="ui-table-head">
                <tr>
                  <th className="py-3 px-6">Site name</th>
                  <th className="py-3 px-4 text-center">Active / Late / OT</th>
                  <th className="py-3 px-4 text-center">GPS location</th>
                  <th className="py-3 px-4 text-center">Radius</th>
                  <th className="py-3 px-4">Policy</th>
                  <th className="py-3 px-6 text-right">Edit</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {siteSummaries.map(({ site, rows, activeCount, workedCount, lateCount, absentCount, sickCount, annualCount, otMin, color }) => {
                  const selected = site.id === activeSiteId;

                  return (
                    <tr
                      key={site.id}
                      onClick={() => setSelectedSiteId(site.id)}
                      className={`cursor-pointer transition-colors ${
                        selected ? color.rowTint : 'hover:bg-[#fafaf9]'
                      }`}
                    >
                      <td className="py-3.5 px-6 font-semibold text-zinc-950">
                        <div className="flex items-center gap-2">
                          <SiteBadge site={site} compact />
                          {!site.isActive && (
                            <span className="text-xs font-medium text-zinc-400">
                              (Inactive)
                            </span>
                          )}
                        </div>
                        <span className="block text-[11px] font-normal text-zinc-500 mt-1 tabular-nums">
                          <span className="num-strong text-zinc-700">{rows.length}</span> staff on{' '}
                          <span className="num-strong text-zinc-700">{rosterDate}</span>
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-xs text-center">
                        <div className="whitespace-nowrap num-strong">
                          <span className="text-emerald-700">
                            {isToday ? `${activeCount} active` : `${workedCount} worked`}
                          </span>
                          <span className="mx-1.5 text-zinc-300 font-normal">·</span>
                          <span className={lateCount > 0 ? 'text-amber-700' : 'text-zinc-500 font-medium'}>
                            {lateCount} late
                          </span>
                          {otMin > 0 && (
                            <>
                              <span className="mx-1.5 text-zinc-300 font-normal">·</span>
                              <span className="text-zinc-950">
                                OT {formatMinutes(otMin)}
                              </span>
                            </>
                          )}
                        </div>
                        {(absentCount > 0 || sickCount > 0 || annualCount > 0) && (
                          <div className="mt-0.5 text-[11px] text-zinc-500 whitespace-nowrap num-strong">
                            {absentCount > 0 && (
                              <span className="text-red-700 mr-2">
                                {absentCount} absent
                              </span>
                            )}
                            {sickCount > 0 && (
                              <span className="text-sky-700 mr-2">{sickCount} sick</span>
                            )}
                            {annualCount > 0 && (
                              <span className="text-sky-700">{annualCount} annual</span>
                            )}
                          </div>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-xs text-center">
                        {site.latitude != null && site.longitude != null ? (
                          <span className="inline-flex items-center justify-center gap-1.5 num-strong text-zinc-800">
                            <MapPin className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                            {site.latitude.toFixed(5)}, {site.longitude.toFixed(5)}
                          </span>
                        ) : (
                          <span className="font-semibold text-amber-700">GPS needed</span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-center num-strong text-xs text-zinc-950">
                        {site.radiusMeters} m
                      </td>
                      <td className="py-3.5 px-4 text-xs text-zinc-600">
                        {getPolicyLabel(site, true)}
                      </td>
                      <td
                        className="py-3.5 px-6 text-right"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={() => openEdit(site)}
                          className="ui-btn-secondary min-h-[32px] px-3 py-1.5 text-xs"
                        >
                          Set GPS / edit
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Selected Site Roster (HR & Admin) */}
      {selectedSite && (
        <section className="ui-panel">
          <div className={`h-[3px] w-full ${selectedSiteColor.bar}`} aria-hidden="true" />
          <div className="px-6 py-3.5 bg-[#fafaf9] border-b border-zinc-200/80 flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-2.5">
              <SiteBadge site={selectedSite} />
              <span className="num-strong text-xs text-zinc-600">
                {rosterDate} ({selectedSiteRows.length} staff)
              </span>
            </div>
            <span className="text-xs text-zinc-500">
              {getPolicyLabel(selectedSite, isAdmin)} ·{' '}
              {isToday ? 'Live status' : 'Historical record'} · Asia/Dubai
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="ui-table-head bg-white">
                <tr>
                  <th className="py-2.5 px-6">Employee</th>
                  <th className="py-2.5 px-4 text-center">Shift</th>
                  <th className="py-2.5 px-4 text-center">In / Out</th>
                  <th className="py-2.5 px-4 text-center">Worked / OT</th>
                  <th className="py-2.5 px-4">Status</th>
                  <th className="py-2.5 px-6 text-right">History</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {selectedSiteRows.map((row) => (
                  <tr key={row.employee.id} className="hover:bg-[#fafaf9] transition-colors">
                    <td className="py-3 px-6 font-semibold text-zinc-950">
                      {row.employee.fullName}
                      {row.source === 'deployment' && (
                        <span className="ml-2 text-[11px] font-semibold text-emerald-700">
                          Deployed
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-center num-strong text-zinc-600">
                      {row.shiftLabel}
                    </td>
                    <td className="py-3 px-4 text-center num-strong text-zinc-900 whitespace-nowrap">
                      {formatDubaiTime(row.punchInAt)} / {formatDubaiTime(row.punchOutAt)}
                      {row.punchInAt && !row.punchOutAt && isToday && (
                        <span className="block font-sans text-[11px] font-semibold text-emerald-700">
                          Active now
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-center num-strong text-zinc-950 whitespace-nowrap">
                      {row.workedMinutes > 0 ? formatMinutes(row.workedMinutes) : '—'}
                      {row.overtimeMinutes > 0 && (
                        <span className="block text-[11px] text-emerald-700">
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
                    <td colSpan={6} className="py-10 px-6 text-center text-zinc-500">
                      No employees assigned or punched at {selectedSite.name} on {rosterDate}.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {isAdmin && (editing || creating) && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/45 backdrop-blur-[2px] p-4 backdrop-enter">
          <div className="w-full max-w-md rounded-2xl border border-zinc-200/90 bg-white p-6 modal-enter">
            <div className="flex items-center justify-between gap-4">
              <h3 className="text-lg font-bold tracking-[-0.02em] text-zinc-950">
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
                  className="ui-input mt-1.5"
                />
              </div>

              <div className="rounded-xl bg-[#fafaf9] border border-zinc-200/80 p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-zinc-900">GPS coordinates</span>
                  <button
                    type="button"
                    onClick={useCurrentLocation}
                    disabled={locating}
                    className="ui-btn-dark min-h-[30px] px-2.5 py-1 text-[11px]"
                  >
                    {locating ? (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    ) : (
                      <Navigation className="h-3 w-3" />
                    )}
                    <span>Use current location</span>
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
                      className="ui-input-sm mt-1 w-full num-strong"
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
                      className="ui-input-sm mt-1 w-full num-strong"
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
                  className="ui-input mt-1.5 num-strong"
                />
              </div>

              <div className="space-y-2 text-xs text-zinc-700 pt-1">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={overtimeEnabled}
                    onChange={(e) => setOvertimeEnabled(e.target.checked)}
                    className="rounded border-zinc-300 accent-emerald-700"
                  />
                  <span>Enable overtime above 10h (max 2h)</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isManualAllowed}
                    onChange={(e) => setIsManualAllowed(e.target.checked)}
                    className="rounded border-zinc-300 accent-emerald-700"
                  />
                  <span>Office mode (frequent Admin manual visits)</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isActive}
                    onChange={(e) => setIsActive(e.target.checked)}
                    className="rounded border-zinc-300 accent-emerald-700"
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
                  className="ui-btn-secondary"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="ui-btn-primary"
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
