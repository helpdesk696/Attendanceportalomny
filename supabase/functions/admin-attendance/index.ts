// ============================================================================
// Omnypark Attendance - Edge Function: admin-attendance
// Phase 6: Server-Side Manual Attendance Entries & Corrections + Audit Log
//
// Deploy in Supabase Dashboard:
//   Edge Functions -> Deploy a new function -> Via Editor
//   Function name: admin-attendance
//   Paste this ENTIRE file and click "Deploy function".
//   Then open Details / Settings and turn OFF "Verify JWT with legacy secret".
//
// Security rules:
// - Strictly Admin-only (checks profiles.role = 'admin' AND is_active = true).
// - Every manual insert or edit REQUIRES a reason, sets is_manual = true,
//   recalculates worked/regular/OT/late/early/half-day on the server using
//   settings, and writes an immutable entry to public.audit_log.
// ============================================================================

import { createClient } from 'npm:@supabase/supabase-js@2';

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const TIME_PATTERN = /^\d{2}:\d{2}$/;
const ALLOWED_STATUS_OVERRIDES = new Set([
  'present',
  'late',
  'half_day',
  'absent',
  'missing_punch_out',
  'leave',
  'holiday',
]);

function buildCorsHeaders(req: Request): Record<string, string> {
  const origin = req.headers.get('Origin') ?? '';
  const configured = (Deno.env.get('ALLOWED_ORIGINS') ?? '')
    .split(',')
    .map((s: string) => s.trim())
    .filter(Boolean);

  let allowOrigin = '';
  if (configured.length > 0) {
    if (origin && configured.includes(origin)) {
      allowOrigin = origin;
    }
  } else if (origin) {
    if (
      origin.startsWith('https://') ||
      origin.startsWith('http://localhost:') ||
      origin.startsWith('http://127.0.0.1:')
    ) {
      allowOrigin = origin;
    }
  }

  const headers: Record<string, string> = {
    'Access-Control-Allow-Headers':
      'authorization, x-client-info, apikey, content-type, x-retry-count, traceparent, tracestate, baggage',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    Vary: 'Origin',
  };

  if (allowOrigin) {
    headers['Access-Control-Allow-Origin'] = allowOrigin;
  }

  return headers;
}

function jsonResponse(
  status: number,
  body: Record<string, unknown>,
  corsHeaders: Record<string, string>
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders,
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
    },
  });
}

function addDays(dateKey: string, days: number): string {
  const d = new Date(`${dateKey}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function getDubaiWeekdayFromDateKey(dateKey: string): number {
  return new Date(`${dateKey}T12:00:00Z`).getUTCDay();
}

function expandDateRange(fromDate: string, toDate: string): string[] {
  const out: string[] = [];
  let cur = fromDate;
  while (cur <= toDate && out.length <= 31) {
    out.push(cur);
    cur = addDays(cur, 1);
  }
  return out;
}

function toDubaiIso(dateKey: string, hhmm: string): string {
  return new Date(`${dateKey}T${hhmm}:00+04:00`).toISOString();
}

function getSupabaseAdminClient() {
  const url = Deno.env.get('SUPABASE_URL');
  const secretKey =
    Deno.env.get('SUPABASE_SECRET_KEY') ??
    Deno.env.get('OMNYPARK_SECRET_KEY') ??
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');

  if (!url || !secretKey) {
    throw new Error('Server secret key is not configured.');
  }

  return createClient(url, secretKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}

Deno.serve(async (req: Request) => {
  const corsHeaders = buildCorsHeaders(req);

  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  if (req.method !== 'POST') {
    return jsonResponse(405, { error: 'Method not allowed.' }, corsHeaders);
  }

  try {
    const authHeader = req.headers.get('Authorization') ?? '';
    const match = authHeader.match(/^Bearer\s+(.+)$/i);
    if (!match) {
      return jsonResponse(401, { error: 'Sign in required.' }, corsHeaders);
    }

    const supabaseAdmin = getSupabaseAdminClient();
    const {
      data: { user },
      error: authErr,
    } = await supabaseAdmin.auth.getUser(match[1].trim());

    if (authErr || !user) {
      return jsonResponse(401, { error: 'Session expired. Please sign in again.' }, corsHeaders);
    }

    const { data: caller } = await supabaseAdmin
      .from('profiles')
      .select('id, username, role, is_active')
      .eq('id', user.id)
      .maybeSingle();

    if (!caller || !caller.is_active || caller.role !== 'admin') {
      return jsonResponse(
        403,
        { error: 'Only Admin accounts can add or edit manual attendance.' },
        corsHeaders
      );
    }

    let body: Record<string, unknown>;
    try {
      body = (await req.json()) as Record<string, unknown>;
    } catch {
      return jsonResponse(400, { error: 'Invalid JSON request body.' }, corsHeaders);
    }

    const action = typeof body.action === 'string' ? body.action.trim() : '';
    const reason = typeof body.reason === 'string' ? body.reason.trim().slice(0, 300) : '';

    if (reason.length < 3) {
      return jsonResponse(
        400,
        { error: 'A clear reason (at least 3 characters) is required for every manual entry.' },
        corsHeaders
      );
    }

    const { data: rawSettings } = await supabaseAdmin
      .from('settings')
      .select('*')
      .eq('id', 1)
      .maybeSingle();

    const settings = {
      lateGraceMin: Number(rawSettings?.late_grace_minutes ?? 10),
      earlyGraceMin: Number(rawSettings?.early_departure_grace_minutes ?? 0),
      halfDayPct: Number(rawSettings?.half_day_threshold_percent ?? 50),
      otAfterHours: Number(rawSettings?.souq_overtime_after_hours ?? 10),
      otMaxHours: Number(rawSettings?.souq_overtime_max_hours ?? 2),
      capAtShiftEnd: Boolean(rawSettings?.cap_worked_at_shift_end ?? true),
    };

    const computeMetrics = (params: {
      siteOvertimeEnabled: boolean;
      scheduledStartIso: string | null;
      scheduledEndIso: string | null;
      punchInIso: string | null;
      punchOutIso: string | null;
      statusOverride: string | null;
    }) => {
      let workedMinutes = 0;
      let regularMinutes = 0;
      let overtimeMinutes = 0;
      let isLate = false;
      let isEarlyDeparture = false;
      let isHalfDay = false;
      let isMissingPunchOut = false;

      if (params.punchInIso && params.scheduledStartIso) {
        isLate =
          Date.parse(params.punchInIso) >
          Date.parse(params.scheduledStartIso) + settings.lateGraceMin * 60000;
      }

      if (params.punchInIso && !params.punchOutIso) {
        isMissingPunchOut = params.statusOverride === 'missing_punch_out';
      }

      if (params.punchInIso && params.punchOutIso) {
        const inMs = Date.parse(params.punchInIso);
        const outMs = Date.parse(params.punchOutIso);
        const schedStartMs = params.scheduledStartIso
          ? Date.parse(params.scheduledStartIso)
          : inMs;
        const schedEndMs = params.scheduledEndIso ? Date.parse(params.scheduledEndIso) : outMs;

        const effectiveInMs = settings.capAtShiftEnd ? Math.max(inMs, schedStartMs) : inMs;
        const effectiveOutMs = settings.capAtShiftEnd ? Math.min(outMs, schedEndMs) : outMs;
        workedMinutes = Math.max(0, Math.floor((effectiveOutMs - effectiveInMs) / 60000));

        const scheduledMinutes = Math.max(0, Math.floor((schedEndMs - schedStartMs) / 60000));
        isEarlyDeparture = params.scheduledEndIso
          ? outMs < schedEndMs - settings.earlyGraceMin * 60000
          : false;
        isHalfDay =
          scheduledMinutes > 0 &&
          workedMinutes < (scheduledMinutes * settings.halfDayPct) / 100;

        if (params.siteOvertimeEnabled) {
          overtimeMinutes = Math.min(
            settings.otMaxHours * 60,
            Math.max(0, workedMinutes - settings.otAfterHours * 60)
          );
        }
        regularMinutes = Math.max(0, workedMinutes - overtimeMinutes);
      }

      let status = 'present';
      if (params.statusOverride && ALLOWED_STATUS_OVERRIDES.has(params.statusOverride)) {
        status = params.statusOverride;
      } else if (!params.punchInIso && !params.punchOutIso) {
        status = 'absent';
      } else if (isMissingPunchOut) {
        status = 'missing_punch_out';
      } else if (isHalfDay) {
        status = 'half_day';
      } else if (isLate) {
        status = 'late';
      } else {
        status = 'present';
      }

      return {
        worked_minutes: workedMinutes,
        regular_minutes: regularMinutes,
        overtime_minutes: overtimeMinutes,
        is_late: isLate,
        is_early_departure: isEarlyDeparture,
        is_half_day: isHalfDay,
        is_missing_punch_out: status === 'missing_punch_out',
        status,
      };
    };

    if (action === 'upsert_manual') {
      const employeeId = typeof body.employeeId === 'string' ? body.employeeId.trim() : '';
      const siteId = typeof body.siteId === 'string' ? body.siteId.trim() : '';
      const fromDate = typeof body.fromDate === 'string' ? body.fromDate.trim() : '';
      const toDate = typeof body.toDate === 'string' ? body.toDate.trim() : fromDate;
      const punchInHHMM =
        typeof body.punchInHHMM === 'string' ? body.punchInHHMM.trim() : '';
      const punchOutHHMM =
        typeof body.punchOutHHMM === 'string' ? body.punchOutHHMM.trim() : '';
      const statusOverride =
        typeof body.statusOverride === 'string' && body.statusOverride.trim() !== ''
          ? body.statusOverride.trim()
          : null;

      if (!UUID_PATTERN.test(employeeId) || !UUID_PATTERN.test(siteId)) {
        return jsonResponse(400, { error: 'Select a valid employee and site.' }, corsHeaders);
      }
      if (!DATE_PATTERN.test(fromDate) || !DATE_PATTERN.test(toDate) || toDate < fromDate) {
        return jsonResponse(400, { error: 'Select a valid date range.' }, corsHeaders);
      }
      if (punchInHHMM && !TIME_PATTERN.test(punchInHHMM)) {
        return jsonResponse(400, { error: 'Invalid punch-in time (use HH:MM).' }, corsHeaders);
      }
      if (punchOutHHMM && !TIME_PATTERN.test(punchOutHHMM)) {
        return jsonResponse(400, { error: 'Invalid punch-out time (use HH:MM).' }, corsHeaders);
      }
      if (statusOverride && !ALLOWED_STATUS_OVERRIDES.has(statusOverride)) {
        return jsonResponse(400, { error: 'Invalid status selected.' }, corsHeaders);
      }

      const dates = expandDateRange(fromDate, toDate);
      if (dates.length > 31) {
        return jsonResponse(
          400,
          { error: 'Please enter at most 31 days per manual batch.' },
          corsHeaders
        );
      }

      const { data: site } = await supabaseAdmin
        .from('sites')
        .select('id, name, overtime_enabled')
        .eq('id', siteId)
        .maybeSingle();

      if (!site) {
        return jsonResponse(404, { error: 'Site not found.' }, corsHeaders);
      }

      let savedCount = 0;

      for (const dateKey of dates) {
        // Resolve schedule/deployment for scheduled_start/scheduled_end reference
        const { data: dep } = await supabaseAdmin
          .from('deployments')
          .select('shift_start, shift_end')
          .eq('employee_id', employeeId)
          .lte('from_date', dateKey)
          .gte('to_date', dateKey)
          .order('updated_at', { ascending: false })
          .limit(1)
          .maybeSingle();

        let schedStartHHMM: string | null = dep?.shift_start?.slice(0, 5) ?? null;
        let schedEndHHMM: string | null = dep?.shift_end?.slice(0, 5) ?? null;

        if (!schedStartHHMM || !schedEndHHMM) {
          const weekday = getDubaiWeekdayFromDateKey(dateKey);
          const { data: sched } = await supabaseAdmin
            .from('schedules')
            .select('shift_start, shift_end, is_off')
            .eq('employee_id', employeeId)
            .eq('weekday', weekday)
            .maybeSingle();

          if (sched && !sched.is_off && sched.shift_start && sched.shift_end) {
            schedStartHHMM = sched.shift_start.slice(0, 5);
            schedEndHHMM = sched.shift_end.slice(0, 5);
          }
        }

        const scheduledStartIso = schedStartHHMM ? toDubaiIso(dateKey, schedStartHHMM) : null;
        const scheduledEndIso =
          schedStartHHMM && schedEndHHMM
            ? toDubaiIso(
                schedEndHHMM <= schedStartHHMM ? addDays(dateKey, 1) : dateKey,
                schedEndHHMM
              )
            : null;

        const punchInIso = punchInHHMM ? toDubaiIso(dateKey, punchInHHMM) : null;
        const punchOutIso = punchOutHHMM
          ? toDubaiIso(
              punchInHHMM && punchOutHHMM <= punchInHHMM ? addDays(dateKey, 1) : dateKey,
              punchOutHHMM
            )
          : null;

        const metrics = computeMetrics({
          siteOvertimeEnabled: Boolean(site.overtime_enabled),
          scheduledStartIso,
          scheduledEndIso,
          punchInIso,
          punchOutIso,
          statusOverride,
        });

        // Update existing row for this employee/date/site if present, else insert new
        const { data: existing } = await supabaseAdmin
          .from('attendance')
          .select('*')
          .eq('employee_id', employeeId)
          .eq('shift_date', dateKey)
          .eq('site_id', siteId)
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle();

        const rowPatch = {
          employee_id: employeeId,
          shift_date: dateKey,
          site_id: siteId,
          schedule_source: existing?.schedule_source ?? 'manual',
          scheduled_start: scheduledStartIso ?? existing?.scheduled_start ?? punchInIso,
          scheduled_end: scheduledEndIso ?? existing?.scheduled_end ?? punchOutIso,
          punch_in_at: punchInIso,
          punch_out_at: punchOutIso,
          is_manual: true,
          manual_reason: reason,
          updated_by: caller.id,
          ...metrics,
        };

        if (existing) {
          const { data: updated, error: updErr } = await supabaseAdmin
            .from('attendance')
            .update(rowPatch)
            .eq('id', existing.id)
            .select('id, shift_date, site_id, punch_in_at, punch_out_at, worked_minutes, overtime_minutes, status, is_manual')
            .single();

          if (updErr) {
            return jsonResponse(500, { error: updErr.message }, corsHeaders);
          }

          await supabaseAdmin.from('audit_log').insert({
            actor_user_id: caller.id,
            actor_username: caller.username,
            action: 'attendance_manual_update',
            entity_table: 'attendance',
            entity_id: existing.id,
            old_value: {
              shift_date: existing.shift_date,
              punch_in_at: existing.punch_in_at,
              punch_out_at: existing.punch_out_at,
              status: existing.status,
              worked_minutes: existing.worked_minutes,
              overtime_minutes: existing.overtime_minutes,
            },
            new_value: updated,
            reason,
          });
        } else {
          const { data: inserted, error: insErr } = await supabaseAdmin
            .from('attendance')
            .insert({
              ...rowPatch,
              created_by: caller.id,
            })
            .select('id, shift_date, site_id, punch_in_at, punch_out_at, worked_minutes, overtime_minutes, status, is_manual')
            .single();

          if (insErr) {
            return jsonResponse(500, { error: insErr.message }, corsHeaders);
          }

          await supabaseAdmin.from('audit_log').insert({
            actor_user_id: caller.id,
            actor_username: caller.username,
            action: 'attendance_manual_insert',
            entity_table: 'attendance',
            entity_id: inserted.id,
            old_value: null,
            new_value: inserted,
            reason,
          });
        }

        savedCount++;
      }

      return jsonResponse(
        200,
        {
          ok: true,
          savedCount,
          message: `Saved ${savedCount} manual attendance ${savedCount === 1 ? 'record' : 'records'} for ${site.name}.`,
        },
        corsHeaders
      );
    }

    return jsonResponse(400, { error: `Unknown action: ${action || 'none'}` }, corsHeaders);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unexpected server error.';
    return jsonResponse(500, { error: message }, corsHeaders);
  }
});
