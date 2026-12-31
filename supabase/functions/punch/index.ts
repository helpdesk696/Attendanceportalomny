// ============================================================================
// Omnypark Attendance - Edge Function: punch
// Phase 5: QR Verification + GPS Radius Check + Atomic Punch In / Out
//
// Deploy in Supabase Dashboard:
//   Edge Functions -> Deploy a new function -> Via Editor
//   Function name: punch
//   Paste this ENTIRE file and click "Deploy function".
//   Then open Details / Settings and turn OFF "Verify JWT with legacy secret"
//   (this function verifies the caller's session token and employee role directly).
//
// Required Secret (already configured in Phase 4):
//   QR_HMAC_SECRET : Exact same secret used by issue-qr-token
//
// Optional Secrets:
//   OMNYPARK_SECRET_KEY : sb_secret_... key if SUPABASE_SECRET_KEY isn't auto-injected
//   ALLOWED_ORIGINS     : Comma-separated live web app URLs for strict CORS
// ============================================================================

import { createClient } from 'npm:@supabase/supabase-js@2';

interface SettingsRow {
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
  max_gps_accuracy_meters: number;
}

interface ResolvedShift {
  source: 'deployment' | 'schedule';
  siteId: string;
  shiftDate: string; // YYYY-MM-DD in Asia/Dubai
  shiftStart: string; // HH:MM
  shiftEnd: string; // HH:MM
  startAtMs: number;
  endAtMs: number;
  startAtIso: string;
  endAtIso: string;
}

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

function fromBase64Url(str: string): Uint8Array {
  const padded = str.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(str.length / 4) * 4, '=');
  const binary = atob(padded);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

function timingSafeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

async function verifyQrToken(
  token: string,
  secret: string,
  nowSec: number
): Promise<{ ok: true; siteId: string } | { ok: false; error: string }> {
  const parts = token.trim().split('.');
  if (parts.length !== 3 || parts[0] !== 'v1') {
    return { ok: false, error: 'Invalid QR code. Scan the official Omnypark branch screen.' };
  }
  const [, payloadB64, sigB64] = parts;
  const encoder = new TextEncoder();

  try {
    const cryptoKey = await crypto.subtle.importKey(
      'raw',
      encoder.encode(secret),
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['sign']
    );
    const expectedSigBuf = await crypto.subtle.sign(
      'HMAC',
      cryptoKey,
      encoder.encode(`v1.${payloadB64}`)
    );
    const expectedSig = new Uint8Array(expectedSigBuf);
    const providedSig = fromBase64Url(sigB64);

    if (!timingSafeEqual(expectedSig, providedSig)) {
      return { ok: false, error: 'QR signature check failed. Scan the live branch screen.' };
    }

    const payloadJson = new TextDecoder().decode(fromBase64Url(payloadB64));
    const payload = JSON.parse(payloadJson) as { s?: unknown; exp?: unknown; iat?: unknown };

    if (typeof payload.s !== 'string' || typeof payload.exp !== 'number') {
      return { ok: false, error: 'QR token data is incomplete.' };
    }
    if (nowSec > payload.exp) {
      return {
        ok: false,
        error: 'This QR code has expired. Scan the fresh code on the branch screen.',
      };
    }

    return { ok: true, siteId: payload.s };
  } catch {
    return { ok: false, error: 'Invalid QR token format.' };
  }
}

function haversineMeters(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371000;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c);
}

// Asia/Dubai is fixed UTC+04:00 (no daylight saving time)
function getDubaiDateKey(ms: number): string {
  const dubaiMs = ms + 4 * 3600 * 1000;
  return new Date(dubaiMs).toISOString().slice(0, 10);
}

function addDays(dateKey: string, days: number): string {
  const d = new Date(`${dateKey}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function getDubaiWeekdayFromDateKey(dateKey: string): number {
  return new Date(`${dateKey}T12:00:00Z`).getUTCDay(); // 0 = Sun .. 6 = Sat
}

function buildShiftRange(dateKey: string, startRaw: string, endRaw: string) {
  const shiftStart = startRaw.slice(0, 5);
  const shiftEnd = endRaw.slice(0, 5);
  const startAtMs = Date.parse(`${dateKey}T${shiftStart}:00+04:00`);
  const endDateKey = shiftEnd <= shiftStart ? addDays(dateKey, 1) : dateKey;
  const endAtMs = Date.parse(`${endDateKey}T${shiftEnd}:00+04:00`);
  return {
    shiftStart,
    shiftEnd,
    startAtMs,
    endAtMs,
    startAtIso: new Date(startAtMs).toISOString(),
    endAtIso: new Date(endAtMs).toISOString(),
  };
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

async function logAttempt(
  // deno-lint-ignore no-explicit-any
  supabaseAdmin: any,
  entry: {
    employeeId: string | null;
    siteId: string | null;
    outcome: 'punch_in' | 'punch_out' | 'rejected' | 'ignored_duplicate';
    reason: string | null;
    accuracyM: number | null;
    distanceM: number | null;
  }
) {
  await supabaseAdmin.from('punch_attempts').insert({
    employee_id: entry.employeeId,
    site_id: entry.siteId,
    outcome: entry.outcome,
    reason: entry.reason,
    gps_accuracy_m: entry.accuracyM,
    distance_m: entry.distanceM,
  });
}

async function resolveShiftForDate(
  // deno-lint-ignore no-explicit-any
  supabaseAdmin: any,
  employeeId: string,
  dateKey: string
): Promise<ResolvedShift | null> {
  // 1. Advance deployment ALWAYS takes priority over normal weekly schedule
  const { data: dep } = await supabaseAdmin
    .from('deployments')
    .select('site_id, shift_start, shift_end')
    .eq('employee_id', employeeId)
    .lte('from_date', dateKey)
    .gte('to_date', dateKey)
    .order('updated_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (dep?.site_id && dep?.shift_start && dep?.shift_end) {
    const range = buildShiftRange(dateKey, dep.shift_start, dep.shift_end);
    return {
      source: 'deployment',
      siteId: dep.site_id,
      shiftDate: dateKey,
      ...range,
    };
  }

  // 2. Fallback to regular weekly schedule
  const weekday = getDubaiWeekdayFromDateKey(dateKey);
  const { data: sched } = await supabaseAdmin
    .from('schedules')
    .select('site_id, shift_start, shift_end, is_off')
    .eq('employee_id', employeeId)
    .eq('weekday', weekday)
    .maybeSingle();

  if (!sched || sched.is_off || !sched.site_id || !sched.shift_start || !sched.shift_end) {
    return null;
  }

  const range = buildShiftRange(dateKey, sched.shift_start, sched.shift_end);
  return {
    source: 'schedule',
    siteId: sched.site_id,
    shiftDate: dateKey,
    ...range,
  };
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
    const hmacSecret = (Deno.env.get('QR_HMAC_SECRET') ?? '').trim();
    if (hmacSecret.length < 24) {
      return jsonResponse(
        500,
        { error: 'QR_HMAC_SECRET is not configured on the server.' },
        corsHeaders
      );
    }

    const authHeader = req.headers.get('Authorization') ?? '';
    const match = authHeader.match(/^Bearer\s+(.+)$/i);
    if (!match) {
      return jsonResponse(401, { error: 'Please sign in first.' }, corsHeaders);
    }
    const jwt = match[1].trim();

    const supabaseAdmin = getSupabaseAdminClient();

    // 1. Verify caller identity
    const {
      data: { user },
      error: authErr,
    } = await supabaseAdmin.auth.getUser(jwt);

    if (authErr || !user) {
      return jsonResponse(401, { error: 'Session expired. Please sign in again.' }, corsHeaders);
    }

    const { data: profile } = await supabaseAdmin
      .from('profiles')
      .select('id, role, employee_id, is_active')
      .eq('id', user.id)
      .maybeSingle();

    if (!profile || !profile.is_active) {
      return jsonResponse(403, { error: 'Your account is inactive.' }, corsHeaders);
    }

    if (profile.role !== 'employee' || !profile.employee_id) {
      return jsonResponse(
        403,
        { error: 'Only employee accounts can punch attendance.' },
        corsHeaders
      );
    }

    const employeeId: string = profile.employee_id;

    let body: Record<string, unknown>;
    try {
      body = (await req.json()) as Record<string, unknown>;
    } catch {
      return jsonResponse(400, { error: 'Invalid request body.' }, corsHeaders);
    }

    const token = typeof body.token === 'string' ? body.token.trim() : '';
    const lat = typeof body.lat === 'number' ? body.lat : Number.NaN;
    const lng = typeof body.lng === 'number' ? body.lng : Number.NaN;
    const accuracyM = typeof body.accuracy === 'number' ? body.accuracy : Number.NaN;

    if (!token) {
      return jsonResponse(400, { error: 'No QR token provided.' }, corsHeaders);
    }

    const nowMs = Date.now();
    const nowSec = Math.floor(nowMs / 1000);
    const nowIso = new Date(nowMs).toISOString();

    // Load calculation settings
    const { data: rawSettings } = await supabaseAdmin
      .from('settings')
      .select('*')
      .eq('id', 1)
      .maybeSingle();

    const settings: SettingsRow = {
      timezone: rawSettings?.timezone ?? 'Asia/Dubai',
      late_grace_minutes: Number(rawSettings?.late_grace_minutes ?? 10),
      early_departure_grace_minutes: Number(rawSettings?.early_departure_grace_minutes ?? 0),
      half_day_threshold_percent: Number(rawSettings?.half_day_threshold_percent ?? 50),
      souq_overtime_after_hours: Number(rawSettings?.souq_overtime_after_hours ?? 10),
      souq_overtime_max_hours: Number(rawSettings?.souq_overtime_max_hours ?? 2),
      cap_worked_at_shift_end: Boolean(rawSettings?.cap_worked_at_shift_end ?? true),
      duplicate_scan_seconds: Number(rawSettings?.duplicate_scan_seconds ?? 120),
      consecutive_shift_window_hours: Number(
        rawSettings?.consecutive_shift_window_hours ?? 2
      ),
      missing_punch_out_hours_after_shift_end: Number(
        rawSettings?.missing_punch_out_hours_after_shift_end ?? 6
      ),
      open_punch_fallback_max_hours: Number(
        rawSettings?.open_punch_fallback_max_hours ?? 16
      ),
      max_gps_accuracy_meters: Number(rawSettings?.max_gps_accuracy_meters ?? 100),
    };

    // 2. Verify signed QR token
    const qrResult = await verifyQrToken(token, hmacSecret, nowSec);
    if (!qrResult.ok) {
      await logAttempt(supabaseAdmin, {
        employeeId,
        siteId: null,
        outcome: 'rejected',
        reason: qrResult.error,
        accuracyM: Number.isFinite(accuracyM) ? accuracyM : null,
        distanceM: null,
      });
      return jsonResponse(400, { error: qrResult.error }, corsHeaders);
    }

    const scannedSiteId = qrResult.siteId;

    // 3. Load scanned site & validate GPS radius + accuracy
    const { data: site } = await supabaseAdmin
      .from('sites')
      .select('id, name, latitude, longitude, radius_meters, overtime_enabled, is_active')
      .eq('id', scannedSiteId)
      .maybeSingle();

    if (!site || !site.is_active) {
      await logAttempt(supabaseAdmin, {
        employeeId,
        siteId: scannedSiteId,
        outcome: 'rejected',
        reason: 'Site not found or inactive',
        accuracyM: Number.isFinite(accuracyM) ? accuracyM : null,
        distanceM: null,
      });
      return jsonResponse(400, { error: 'This site is inactive or unknown.' }, corsHeaders);
    }

    if (
      !Number.isFinite(lat) ||
      !Number.isFinite(lng) ||
      !Number.isFinite(accuracyM) ||
      lat < -90 ||
      lat > 90 ||
      lng < -180 ||
      lng > 180 ||
      accuracyM < 0
    ) {
      await logAttempt(supabaseAdmin, {
        employeeId,
        siteId: site.id,
        outcome: 'rejected',
        reason: 'Missing or invalid GPS coordinates',
        accuracyM: null,
        distanceM: null,
      });
      return jsonResponse(
        400,
        { error: 'Location permission is required. Turn on GPS and try again.' },
        corsHeaders
      );
    }

    if (accuracyM > settings.max_gps_accuracy_meters) {
      const msg = `GPS accuracy is too weak (${Math.round(accuracyM)} m). Step closer to the entrance or window and retry.`;
      await logAttempt(supabaseAdmin, {
        employeeId,
        siteId: site.id,
        outcome: 'rejected',
        reason: msg,
        accuracyM,
        distanceM: null,
      });
      return jsonResponse(400, { error: msg }, corsHeaders);
    }

    if (site.latitude == null || site.longitude == null) {
      const msg = `GPS coordinates are not set for ${site.name} yet. Ask Admin to save this site's location first.`;
      await logAttempt(supabaseAdmin, {
        employeeId,
        siteId: site.id,
        outcome: 'rejected',
        reason: msg,
        accuracyM,
        distanceM: null,
      });
      return jsonResponse(400, { error: msg }, corsHeaders);
    }

    const distanceM = haversineMeters(lat, lng, site.latitude, site.longitude);
    if (distanceM > site.radius_meters) {
      const msg = `You are ${distanceM} m away from ${site.name}. Move within ${site.radius_meters} m to punch.`;
      await logAttempt(supabaseAdmin, {
        employeeId,
        siteId: site.id,
        outcome: 'rejected',
        reason: msg,
        accuracyM,
        distanceM,
      });
      return jsonResponse(403, { error: msg }, corsHeaders);
    }

    // 4. Resolve today's & yesterday's shifts (deployments override regular schedules)
    const todayKey = getDubaiDateKey(nowMs);
    const yesterdayKey = addDays(todayKey, -1);

    const [todayShift, yesterdayShift] = await Promise.all([
      resolveShiftForDate(supabaseAdmin, employeeId, todayKey),
      resolveShiftForDate(supabaseAdmin, employeeId, yesterdayKey),
    ]);

    // 5. Check most recent open punch (for punch-out or missing_punch_out cutoff)
    const { data: openPunch } = await supabaseAdmin
      .from('attendance')
      .select(
        'id, site_id, shift_date, scheduled_start, scheduled_end, punch_in_at, is_late'
      )
      .eq('employee_id', employeeId)
      .not('punch_in_at', 'is', null)
      .is('punch_out_at', null)
      .eq('is_missing_punch_out', false)
      .order('punch_in_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    // Check duplicate scan window (against latest punch in/out)
    const { data: latestRow } = await supabaseAdmin
      .from('attendance')
      .select('id, punch_in_at, punch_out_at, scheduled_start')
      .eq('employee_id', employeeId)
      .order('updated_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    const latestEventMs = latestRow
      ? Math.max(
          latestRow.punch_in_at ? Date.parse(latestRow.punch_in_at) : 0,
          latestRow.punch_out_at ? Date.parse(latestRow.punch_out_at) : 0
        )
      : 0;

    const withinDuplicateWindow =
      latestEventMs > 0 && nowMs - latestEventMs < settings.duplicate_scan_seconds * 1000;

    // Consecutive shift exception (Withanage Sat 07:00 changeover):
    // allow immediate punch-in right after a punch-out if a NEW shift starts within 2h.
    const isConsecutiveShiftStart =
      Boolean(latestRow?.punch_out_at) &&
      !openPunch &&
      todayShift !== null &&
      todayShift.siteId === scannedSiteId &&
      todayShift.startAtIso !== latestRow?.scheduled_start &&
      Math.abs(nowMs - todayShift.startAtMs) <=
        settings.consecutive_shift_window_hours * 3600 * 1000;

    if (withinDuplicateWindow && !isConsecutiveShiftStart) {
      await logAttempt(supabaseAdmin, {
        employeeId,
        siteId: site.id,
        outcome: 'ignored_duplicate',
        reason: `Ignored duplicate scan within ${settings.duplicate_scan_seconds}s`,
        accuracyM,
        distanceM,
      });
      return jsonResponse(
        200,
        {
          ok: true,
          action: 'ignored_duplicate',
          siteName: site.name,
          serverTime: nowIso,
          message: 'Your scan was already recorded moments ago.',
        },
        corsHeaders
      );
    }

    // Handle existing open punch
    let closedMissingPunchOut = false;
    if (openPunch) {
      const punchInMs = Date.parse(openPunch.punch_in_at);
      const cutoffMs = openPunch.scheduled_end
        ? Date.parse(openPunch.scheduled_end) +
          settings.missing_punch_out_hours_after_shift_end * 3600 * 1000
        : punchInMs + settings.open_punch_fallback_max_hours * 3600 * 1000;

      if (nowMs > cutoffMs) {
        // Past cutoff: flag old shift as missing_punch_out and proceed to new punch-in
        await supabaseAdmin
          .from('attendance')
          .update({
            is_missing_punch_out: true,
            status: 'missing_punch_out',
          })
          .eq('id', openPunch.id);
        closedMissingPunchOut = true;
      } else {
        // Valid punch-out! Must scan the SAME site where punched in
        if (openPunch.site_id !== site.id) {
          const { data: openSite } = await supabaseAdmin
            .from('sites')
            .select('name')
            .eq('id', openPunch.site_id)
            .maybeSingle();
          const msg = `You are currently punched in at ${openSite?.name ?? 'another site'}. Scan that site's QR code to punch out.`;
          await logAttempt(supabaseAdmin, {
            employeeId,
            siteId: site.id,
            outcome: 'rejected',
            reason: msg,
            accuracyM,
            distanceM,
          });
          return jsonResponse(403, { error: msg }, corsHeaders);
        }

        // Calculate worked hours, regular, overtime, early departure, half-day
        const schedStartMs = openPunch.scheduled_start
          ? Date.parse(openPunch.scheduled_start)
          : punchInMs;
        const schedEndMs = openPunch.scheduled_end
          ? Date.parse(openPunch.scheduled_end)
          : nowMs;

        const effectiveInMs = settings.cap_worked_at_shift_end
          ? Math.max(punchInMs, schedStartMs)
          : punchInMs;
        const effectiveOutMs = settings.cap_worked_at_shift_end
          ? Math.min(nowMs, schedEndMs)
          : nowMs;

        const workedMinutes = Math.max(
          0,
          Math.floor((effectiveOutMs - effectiveInMs) / 60000)
        );
        const scheduledMinutes = Math.max(
          0,
          Math.floor((schedEndMs - schedStartMs) / 60000)
        );

        const isEarlyDeparture = openPunch.scheduled_end
          ? nowMs < schedEndMs - settings.early_departure_grace_minutes * 60000
          : false;

        const isHalfDay =
          scheduledMinutes > 0 &&
          workedMinutes < (scheduledMinutes * settings.half_day_threshold_percent) / 100;

        let overtimeMinutes = 0;
        if (site.overtime_enabled) {
          const otThresholdMin = settings.souq_overtime_after_hours * 60;
          const otMaxMin = settings.souq_overtime_max_hours * 60;
          overtimeMinutes = Math.min(otMaxMin, Math.max(0, workedMinutes - otThresholdMin));
        }

        const regularMinutes = Math.max(0, workedMinutes - overtimeMinutes);
        const status = isHalfDay
          ? 'half_day'
          : openPunch.is_late
            ? 'late'
            : 'present';

        const { error: updErr } = await supabaseAdmin
          .from('attendance')
          .update({
            punch_out_at: nowIso,
            punch_out_lat: lat,
            punch_out_lng: lng,
            punch_out_accuracy_m: accuracyM,
            worked_minutes: workedMinutes,
            regular_minutes: regularMinutes,
            overtime_minutes: overtimeMinutes,
            is_early_departure: isEarlyDeparture,
            is_half_day: isHalfDay,
            status,
          })
          .eq('id', openPunch.id);

        if (updErr) {
          return jsonResponse(500, { error: 'Could not save punch out.' }, corsHeaders);
        }

        await logAttempt(supabaseAdmin, {
          employeeId,
          siteId: site.id,
          outcome: 'punch_out',
          reason: `Punched out (${workedMinutes} min worked, ${overtimeMinutes} min OT)`,
          accuracyM,
          distanceM,
        });

        const hrs = Math.floor(workedMinutes / 60);
        const mins = workedMinutes % 60;
        return jsonResponse(
          200,
          {
            ok: true,
            action: 'punch_out',
            siteName: site.name,
            shiftDate: openPunch.shift_date,
            serverTime: nowIso,
            workedMinutes,
            overtimeMinutes,
            isEarlyDeparture,
            isHalfDay,
            message: `Punched out at ${site.name} · Worked ${hrs}h ${mins}m${overtimeMinutes > 0 ? ` (${Math.round((overtimeMinutes / 60) * 10) / 10}h OT)` : ''}.`,
          },
          corsHeaders
        );
      }
    }

    // 6. PUNCH IN: Match today's shift or an overnight shift started yesterday
    let matchedShift: ResolvedShift | null = null;
    const cutoffWindowMs = settings.missing_punch_out_hours_after_shift_end * 3600 * 1000;

    if (todayShift && todayShift.siteId === site.id) {
      matchedShift = todayShift;
    } else if (
      yesterdayShift &&
      yesterdayShift.siteId === site.id &&
      yesterdayShift.endAtMs > Date.parse(`${todayKey}T00:00:00+04:00`) &&
      nowMs <= yesterdayShift.endAtMs + cutoffWindowMs
    ) {
      matchedShift = yesterdayShift;
    }

    if (!matchedShift) {
      let msg = `You are not scheduled at ${site.name} today.`;
      if (todayShift) {
        const { data: schedSite } = await supabaseAdmin
          .from('sites')
          .select('name')
          .eq('id', todayShift.siteId)
          .maybeSingle();
        msg = `Today you are assigned to ${schedSite?.name ?? 'another site'} (${todayShift.shiftStart}–${todayShift.shiftEnd}), not ${site.name}.`;
      } else {
        msg = `Today is your weekly off (no shift scheduled at ${site.name}). Contact Admin if you were deployed.`;
      }

      await logAttempt(supabaseAdmin, {
        employeeId,
        siteId: site.id,
        outcome: 'rejected',
        reason: msg,
        accuracyM,
        distanceM,
      });
      return jsonResponse(403, { error: msg }, corsHeaders);
    }

    // Prevent double punch-in for the exact same shift already completed
    const { data: existingShiftRow } = await supabaseAdmin
      .from('attendance')
      .select('id, punch_out_at')
      .eq('employee_id', employeeId)
      .eq('shift_date', matchedShift.shiftDate)
      .eq('site_id', matchedShift.siteId)
      .eq('scheduled_start', matchedShift.startAtIso)
      .maybeSingle();

    if (existingShiftRow) {
      const msg = 'You already completed this shift today.';
      await logAttempt(supabaseAdmin, {
        employeeId,
        siteId: site.id,
        outcome: 'rejected',
        reason: msg,
        accuracyM,
        distanceM,
      });
      return jsonResponse(400, { error: msg }, corsHeaders);
    }

    const isLate =
      nowMs > matchedShift.startAtMs + settings.late_grace_minutes * 60000;

    const { error: insErr } = await supabaseAdmin.from('attendance').insert({
      employee_id: employeeId,
      shift_date: matchedShift.shiftDate,
      site_id: site.id,
      schedule_source: matchedShift.source,
      scheduled_start: matchedShift.startAtIso,
      scheduled_end: matchedShift.endAtIso,
      punch_in_at: nowIso,
      punch_in_lat: lat,
      punch_in_lng: lng,
      punch_in_accuracy_m: accuracyM,
      is_late: isLate,
      is_manual: false,
      status: isLate ? 'late' : 'present',
    });

    if (insErr) {
      return jsonResponse(
        500,
        { error: `Could not record punch in: ${insErr.message}` },
        corsHeaders
      );
    }

    await logAttempt(supabaseAdmin, {
      employeeId,
      siteId: site.id,
      outcome: 'punch_in',
      reason: `Punched in (${matchedShift.source}${closedMissingPunchOut ? '; prior shift marked missing punch-out' : ''})`,
      accuracyM,
      distanceM,
    });

    return jsonResponse(
      200,
      {
        ok: true,
        action: 'punch_in',
        siteName: site.name,
        shiftDate: matchedShift.shiftDate,
        scheduleSource: matchedShift.source,
        serverTime: nowIso,
        isLate,
        message: `Punched in at ${site.name}${isLate ? ' (Late)' : ' (On time)'}${closedMissingPunchOut ? '. Previous open shift was marked Missing punch-out.' : '.'}`,
      },
      corsHeaders
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unexpected server error.';
    return jsonResponse(500, { error: message }, corsHeaders);
  }
});
