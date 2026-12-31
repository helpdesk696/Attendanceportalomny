// ============================================================================
// Omnypark Attendance - Edge Function: issue-qr-token
// Phase 4: Signed Rotating QR Token Generator (HMAC-SHA256)
//
// Deploy in Supabase Dashboard:
//   Edge Functions -> Deploy a new function -> Via Editor
//   Function name: issue-qr-token
//   Paste this ENTIRE file and click "Deploy function".
//   Then open Details / Settings and turn OFF "Verify JWT with legacy secret"
//   (this function verifies the caller's session token and role directly).
//
// Required Secret (Edge Functions -> Secrets):
//   QR_HMAC_SECRET : A long random secret string (at least 24 characters).
//                    The EXACT same secret will verify tokens in Phase 5.
//
// Optional Secrets:
//   OMNYPARK_SECRET_KEY : sb_secret_... key if SUPABASE_SECRET_KEY isn't auto-injected
//   ALLOWED_ORIGINS     : Comma-separated live web app URLs for strict CORS
//
// Token format (NOT a link — QR encodes only this compact signed string):
//   v1.<base64url(payloadJSON)>.<base64url(hmacSha256)>
// ============================================================================

import { createClient } from 'npm:@supabase/supabase-js@2';

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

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

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function randomHexNonce(byteLength = 6): string {
  const bytes = new Uint8Array(byteLength);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

async function signToken(
  payload: { s: string; iat: number; exp: number; n: string },
  secret: string
): Promise<string> {
  const encoder = new TextEncoder();
  const payloadB64 = toBase64Url(encoder.encode(JSON.stringify(payload)));
  const message = `v1.${payloadB64}`;

  const cryptoKey = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sigBuffer = await crypto.subtle.sign('HMAC', cryptoKey, encoder.encode(message));
  const sigB64 = toBase64Url(new Uint8Array(sigBuffer));
  return `${message}.${sigB64}`;
}

function getSupabaseAdminClient() {
  const url = Deno.env.get('SUPABASE_URL');
  const secretKey =
    Deno.env.get('SUPABASE_SECRET_KEY') ??
    Deno.env.get('OMNYPARK_SECRET_KEY') ??
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');

  if (!url || !secretKey) {
    throw new Error(
      'Server secret key is not configured. Add OMNYPARK_SECRET_KEY in Edge Functions -> Secrets.'
    );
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
    const hmacSecret = (Deno.env.get('QR_HMAC_SECRET') ?? '').trim();
    if (hmacSecret.length < 24) {
      return jsonResponse(
        500,
        {
          error:
            'QR_HMAC_SECRET is missing or too short. Add a random secret (24+ characters) in Supabase -> Edge Functions -> Secrets.',
        },
        corsHeaders
      );
    }

    const authHeader = req.headers.get('Authorization') ?? '';
    const match = authHeader.match(/^Bearer\s+(.+)$/i);
    if (!match) {
      return jsonResponse(401, { error: 'Sign in required.' }, corsHeaders);
    }
    const jwt = match[1].trim();

    const supabaseAdmin = getSupabaseAdminClient();

    // 1. Verify caller identity via Supabase Auth
    const {
      data: { user },
      error: authError,
    } = await supabaseAdmin.auth.getUser(jwt);

    if (authError || !user) {
      return jsonResponse(
        401,
        { error: 'Session expired. Please sign in again.' },
        corsHeaders
      );
    }

    // 2. Load caller profile & enforce role scoping
    const { data: profile, error: profErr } = await supabaseAdmin
      .from('profiles')
      .select('id, role, assigned_site_id, is_active')
      .eq('id', user.id)
      .maybeSingle();

    if (profErr || !profile || !profile.is_active) {
      return jsonResponse(
        403,
        { error: 'Account is inactive or not found.' },
        corsHeaders
      );
    }

    if (profile.role !== 'branch_screen' && profile.role !== 'admin') {
      return jsonResponse(
        403,
        { error: 'Only Branch Screen or Admin accounts can display site QR codes.' },
        corsHeaders
      );
    }

    // Parse optional siteId body
    let requestedSiteId = '';
    try {
      const body = (await req.json()) as Record<string, unknown>;
      if (typeof body?.siteId === 'string') {
        requestedSiteId = body.siteId.trim();
      }
    } catch {
      // Empty body is fine for branch_screen callers
    }

    // 3. Determine strictly authorized siteId
    let siteId: string;
    if (profile.role === 'branch_screen') {
      if (!profile.assigned_site_id) {
        return jsonResponse(
          403,
          { error: 'This Branch Screen account is not assigned to a site.' },
          corsHeaders
        );
      }
      if (requestedSiteId && requestedSiteId !== profile.assigned_site_id) {
        return jsonResponse(
          403,
          { error: 'This Branch Screen login can only display its own assigned site QR.' },
          corsHeaders
        );
      }
      siteId = profile.assigned_site_id;
    } else {
      if (!requestedSiteId || !UUID_PATTERN.test(requestedSiteId)) {
        return jsonResponse(
          400,
          { error: 'A valid siteId is required for Admin QR display.' },
          corsHeaders
        );
      }
      siteId = requestedSiteId;
    }

    // 4. Verify site exists and is active
    const { data: site, error: siteErr } = await supabaseAdmin
      .from('sites')
      .select('id, name, is_active')
      .eq('id', siteId)
      .maybeSingle();

    if (siteErr || !site) {
      return jsonResponse(404, { error: 'Site not found.' }, corsHeaders);
    }
    if (!site.is_active) {
      return jsonResponse(400, { error: 'This site is currently inactive.' }, corsHeaders);
    }

    // 5. Read refresh / validity durations from settings table
    const { data: settings } = await supabaseAdmin
      .from('settings')
      .select('qr_refresh_seconds, qr_validity_seconds')
      .eq('id', 1)
      .maybeSingle();

    const refreshSeconds = Math.max(10, Number(settings?.qr_refresh_seconds ?? 30));
    const validitySeconds = Math.max(
      refreshSeconds + 5,
      Number(settings?.qr_validity_seconds ?? 45)
    );

    const nowMs = Date.now();
    const iat = Math.floor(nowMs / 1000);
    const exp = iat + validitySeconds;

    const token = await signToken(
      {
        s: site.id,
        iat,
        exp,
        n: randomHexNonce(6),
      },
      hmacSecret
    );

    return jsonResponse(
      200,
      {
        token,
        siteId: site.id,
        siteName: site.name,
        issuedAt: new Date(iat * 1000).toISOString(),
        expiresAt: new Date(exp * 1000).toISOString(),
        serverTime: new Date(nowMs).toISOString(),
        refreshSeconds,
        validitySeconds,
      },
      corsHeaders
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unexpected server error.';
    return jsonResponse(500, { error: message }, corsHeaders);
  }
});
