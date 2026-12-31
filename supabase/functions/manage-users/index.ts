// ============================================================================
// Omnypark Attendance - Edge Function: manage-users
// Phase 3: Account Management & First-Login Password Change
//
// Deploy in Supabase Dashboard:
//   Edge Functions -> Deploy a new function -> Via Editor
//   Function name: manage-users
//   Paste this ENTIRE file and click "Deploy function".
//
// Optional Secrets (Edge Functions -> Secrets):
//   OMNYPARK_SECRET_KEY : Paste your sb_secret_... key if SUPABASE_SECRET_KEY
//                         is not auto-injected in your project.
//   ALLOWED_ORIGINS     : Comma-separated live web app URLs for strict CORS
//                         (e.g. https://omnypark-attendance.example.workers.dev)
//
// Security rules:
// - Never logs or stores passwords in audit_log.
// - Never trusts client-supplied role or user IDs for authorization.
// - Every Admin action verifies the caller's session JWT and checks
//   public.profiles (role = 'admin' AND is_active = true).
// ============================================================================

import { createClient } from 'npm:@supabase/supabase-js@2';

const INTERNAL_EMAIL_DOMAIN = 'omnypark.internal';
const ALLOWED_ROLES = new Set(['employee', 'hr', 'admin', 'branch_screen']);
const USERNAME_PATTERN = /^[a-z0-9._-]{3,64}$/;
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type UserRole = 'employee' | 'hr' | 'admin' | 'branch_screen';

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
    // Before ALLOWED_ORIGINS is locked to the final Cloudflare URL,
    // allow explicit HTTPS origins and local dev origins (never wildcard *).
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
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

function validatePassword(raw: unknown): { ok: true; value: string } | { ok: false; message: string } {
  if (typeof raw !== 'string') {
    return { ok: false, message: 'Password is required.' };
  }
  const value = raw;
  if (value.length < 8) {
    return { ok: false, message: 'Password must be at least 8 characters long.' };
  }
  if (value.length > 128) {
    return { ok: false, message: 'Password must be 128 characters or fewer.' };
  }
  if (!/[A-Za-z]/.test(value) || !/[0-9]/.test(value)) {
    return {
      ok: false,
      message: 'Password must include at least one letter and one number.',
    };
  }
  return { ok: true, value };
}

function normalizeUsername(raw: unknown): { ok: true; value: string } | { ok: false; message: string } {
  if (typeof raw !== 'string') {
    return { ok: false, message: 'Username is required.' };
  }
  const value = raw.trim().toLowerCase();
  if (!USERNAME_PATTERN.test(value)) {
    return {
      ok: false,
      message:
        'Username must be 3–64 characters using lowercase letters, numbers, dots, underscores, or hyphens.',
    };
  }
  return { ok: true, value };
}

function cleanText(raw: unknown, maxLen: number): string {
  if (typeof raw !== 'string') return '';
  return raw.trim().slice(0, maxLen);
}

function getSupabaseAdminClient() {
  const url = Deno.env.get('SUPABASE_URL');
  const secretKey =
    Deno.env.get('SUPABASE_SECRET_KEY') ??
    Deno.env.get('OMNYPARK_SECRET_KEY') ??
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');

  if (!url || !secretKey) {
    throw new Error(
      'Server secret key is not configured. Add OMNYPARK_SECRET_KEY (your sb_secret_... key) in Edge Functions -> Secrets.'
    );
  }

  return createClient(url, secretKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}

async function writeAuditLog(
  // deno-lint-ignore no-explicit-any
  supabaseAdmin: any,
  entry: {
    actorUserId: string;
    actorUsername: string;
    action: string;
    entityTable: string;
    entityId: string | null;
    oldValue: Record<string, unknown> | null;
    newValue: Record<string, unknown> | null;
    reason: string;
  }
) {
  const { error } = await supabaseAdmin.from('audit_log').insert({
    actor_user_id: entry.actorUserId,
    actor_username: entry.actorUsername,
    action: entry.action,
    entity_table: entry.entityTable,
    entity_id: entry.entityId,
    old_value: entry.oldValue,
    new_value: entry.newValue,
    reason: entry.reason,
  });
  if (error) {
    console.error('Failed to write audit_log entry:', error.message);
  }
}

Deno.serve(async (req: Request) => {
  const corsHeaders = buildCorsHeaders(req);

  // Handle CORS preflight first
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
    const token = match[1].trim();

    const supabaseAdmin = getSupabaseAdminClient();

    // 1. Verify caller's JWT directly with Supabase Auth
    const {
      data: { user: callerUser },
      error: authError,
    } = await supabaseAdmin.auth.getUser(token);

    if (authError || !callerUser) {
      return jsonResponse(401, { error: 'Invalid or expired session. Please sign in again.' }, corsHeaders);
    }

    // 2. Load caller profile and ensure account is active
    const { data: callerProfile, error: callerProfileError } = await supabaseAdmin
      .from('profiles')
      .select('id, username, full_name, role, is_active')
      .eq('id', callerUser.id)
      .maybeSingle();

    if (callerProfileError || !callerProfile) {
      return jsonResponse(403, { error: 'Account profile not found.' }, corsHeaders);
    }
    if (!callerProfile.is_active) {
      return jsonResponse(403, { error: 'Your account has been deactivated.' }, corsHeaders);
    }

    let payload: Record<string, unknown>;
    try {
      payload = (await req.json()) as Record<string, unknown>;
    } catch {
      return jsonResponse(400, { error: 'Invalid JSON request body.' }, corsHeaders);
    }

    const action = cleanText(payload.action, 64);

    // ------------------------------------------------------------------------
    // ACTION 1: change_own_password (allowed for any active signed-in user)
    // ------------------------------------------------------------------------
    if (action === 'change_own_password') {
      const pw = validatePassword(payload.newPassword);
      if (!pw.ok) {
        return jsonResponse(400, { error: pw.message }, corsHeaders);
      }

      const { error: updatePwError } = await supabaseAdmin.auth.admin.updateUserById(
        callerUser.id,
        { password: pw.value }
      );
      if (updatePwError) {
        return jsonResponse(400, { error: updatePwError.message }, corsHeaders);
      }

      const { error: clearFlagError } = await supabaseAdmin
        .from('profiles')
        .update({ must_change_password: false })
        .eq('id', callerUser.id);

      if (clearFlagError) {
        return jsonResponse(
          500,
          { error: 'Password updated, but failed to clear first-login flag.' },
          corsHeaders
        );
      }

      await writeAuditLog(supabaseAdmin, {
        actorUserId: callerProfile.id,
        actorUsername: callerProfile.username,
        action: 'password_changed',
        entityTable: 'profiles',
        entityId: callerProfile.id,
        oldValue: null,
        newValue: { must_change_password: false },
        reason: 'User changed own password',
      });

      return jsonResponse(200, { ok: true }, corsHeaders);
    }

    // All remaining actions strictly require role === 'admin'
    if (callerProfile.role !== 'admin') {
      return jsonResponse(
        403,
        { error: 'Only Admin accounts can manage users.' },
        corsHeaders
      );
    }

    // ------------------------------------------------------------------------
    // ACTION 2: create_user (Admin only)
    // ------------------------------------------------------------------------
    if (action === 'create_user') {
      const usernameRes = normalizeUsername(payload.username);
      if (!usernameRes.ok) {
        return jsonResponse(400, { error: usernameRes.message }, corsHeaders);
      }
      const username = usernameRes.value;

      const fullName = cleanText(payload.fullName, 120);
      if (fullName.length < 2) {
        return jsonResponse(400, { error: 'Full name is required.' }, corsHeaders);
      }

      const roleRaw = cleanText(payload.role, 32);
      if (!ALLOWED_ROLES.has(roleRaw)) {
        return jsonResponse(400, { error: 'Invalid role selected.' }, corsHeaders);
      }
      const role = roleRaw as UserRole;

      const pw = validatePassword(payload.tempPassword);
      if (!pw.ok) {
        return jsonResponse(400, { error: pw.message }, corsHeaders);
      }

      const assignedSiteId = cleanText(payload.assignedSiteId, 64) || null;
      const primarySiteId = cleanText(payload.primarySiteId, 64) || null;
      const existingEmployeeId = cleanText(payload.employeeId, 64) || null;
      const isReliever = Boolean(payload.isReliever);

      if (role === 'branch_screen') {
        if (!assignedSiteId || !UUID_PATTERN.test(assignedSiteId)) {
          return jsonResponse(
            400,
            { error: 'Branch Screen accounts must be assigned to a site.' },
            corsHeaders
          );
        }
      }

      // Check username uniqueness in profiles
      const { data: existingProfile } = await supabaseAdmin
        .from('profiles')
        .select('id')
        .eq('username', username)
        .maybeSingle();

      if (existingProfile) {
        return jsonResponse(
          400,
          { error: `Username "${username}" already has an account.` },
          corsHeaders
        );
      }

      // Validate linked employee or new employee site before creating Auth user
      let linkedEmployeeId: string | null = null;
      let createdNewEmployee = false;

      if (role === 'employee') {
        if (existingEmployeeId) {
          if (!UUID_PATTERN.test(existingEmployeeId)) {
            return jsonResponse(400, { error: 'Invalid employee selection.' }, corsHeaders);
          }
          const { data: empRow, error: empErr } = await supabaseAdmin
            .from('employees')
            .select('id, user_id, username, full_name')
            .eq('id', existingEmployeeId)
            .maybeSingle();

          if (empErr || !empRow) {
            return jsonResponse(400, { error: 'Selected employee was not found.' }, corsHeaders);
          }
          if (empRow.user_id) {
            return jsonResponse(
              400,
              { error: 'This employee already has a login account.' },
              corsHeaders
            );
          }
          linkedEmployeeId = empRow.id;
        } else {
          if (!primarySiteId || !UUID_PATTERN.test(primarySiteId)) {
            return jsonResponse(
              400,
              { error: 'Select a primary site for the new employee.' },
              corsHeaders
            );
          }
          // Check employee username conflict
          const { data: empByUsername } = await supabaseAdmin
            .from('employees')
            .select('id')
            .eq('username', username)
            .maybeSingle();
          if (empByUsername) {
            return jsonResponse(
              400,
              {
                error: `Employee "${username}" already exists. Link them from the Existing Staff list instead.`,
              },
              corsHeaders
            );
          }
        }
      }

      // Create Supabase Auth user with internal email mapping
      const internalEmail = `${username}@${INTERNAL_EMAIL_DOMAIN}`;
      const { data: authData, error: createAuthError } =
        await supabaseAdmin.auth.admin.createUser({
          email: internalEmail,
          password: pw.value,
          email_confirm: true,
          user_metadata: {
            username,
            full_name: fullName,
          },
        });

      if (createAuthError || !authData.user) {
        return jsonResponse(
          400,
          { error: createAuthError?.message ?? 'Could not create auth user.' },
          corsHeaders
        );
      }

      const newUserId = authData.user.id;

      // Link existing employee or insert new employee record
      if (role === 'employee') {
        if (linkedEmployeeId) {
          const { error: linkErr } = await supabaseAdmin
            .from('employees')
            .update({ user_id: newUserId })
            .eq('id', linkedEmployeeId);

          if (linkErr) {
            await supabaseAdmin.auth.admin.deleteUser(newUserId);
            return jsonResponse(
              500,
              { error: `Failed to link employee record: ${linkErr.message}` },
              corsHeaders
            );
          }
        } else {
          const { data: newEmp, error: newEmpErr } = await supabaseAdmin
            .from('employees')
            .insert({
              username,
              full_name: fullName,
              primary_site_id: primarySiteId,
              is_reliever: isReliever,
              is_active: true,
              user_id: newUserId,
            })
            .select('id')
            .single();

          if (newEmpErr || !newEmp) {
            await supabaseAdmin.auth.admin.deleteUser(newUserId);
            return jsonResponse(
              500,
              { error: `Failed to create employee record: ${newEmpErr?.message}` },
              corsHeaders
            );
          }
          linkedEmployeeId = newEmp.id;
          createdNewEmployee = true;
        }
      }

      // Insert profile row (must_change_password = true for every new login)
      const { data: createdProfile, error: profileInsertErr } = await supabaseAdmin
        .from('profiles')
        .insert({
          id: newUserId,
          username,
          full_name: fullName,
          role,
          employee_id: role === 'employee' ? linkedEmployeeId : null,
          assigned_site_id: role === 'branch_screen' ? assignedSiteId : null,
          must_change_password: true,
          is_active: true,
        })
        .select('id, username, full_name, role, employee_id, assigned_site_id, must_change_password, is_active')
        .single();

      if (profileInsertErr || !createdProfile) {
        // Roll back created records cleanly
        if (role === 'employee' && linkedEmployeeId) {
          if (createdNewEmployee) {
            await supabaseAdmin.from('employees').delete().eq('id', linkedEmployeeId);
          } else {
            await supabaseAdmin
              .from('employees')
              .update({ user_id: null })
              .eq('id', linkedEmployeeId);
          }
        }
        await supabaseAdmin.auth.admin.deleteUser(newUserId);
        return jsonResponse(
          500,
          { error: `Failed to create profile: ${profileInsertErr?.message}` },
          corsHeaders
        );
      }

      await writeAuditLog(supabaseAdmin, {
        actorUserId: callerProfile.id,
        actorUsername: callerProfile.username,
        action: 'user_created',
        entityTable: 'profiles',
        entityId: createdProfile.id,
        oldValue: null,
        newValue: {
          username: createdProfile.username,
          full_name: createdProfile.full_name,
          role: createdProfile.role,
          employee_id: createdProfile.employee_id,
          assigned_site_id: createdProfile.assigned_site_id,
          created_new_employee: createdNewEmployee,
        },
        reason: cleanText(payload.reason, 240) || 'Admin created new user account',
      });

      return jsonResponse(200, { ok: true, profile: createdProfile }, corsHeaders);
    }

    // ------------------------------------------------------------------------
    // ACTION 3: reset_password (Admin only)
    // ------------------------------------------------------------------------
    if (action === 'reset_password') {
      const userId = cleanText(payload.userId, 64);
      if (!UUID_PATTERN.test(userId)) {
        return jsonResponse(400, { error: 'Valid user ID is required.' }, corsHeaders);
      }

      const pw = validatePassword(payload.tempPassword);
      if (!pw.ok) {
        return jsonResponse(400, { error: pw.message }, corsHeaders);
      }

      const { data: targetProfile } = await supabaseAdmin
        .from('profiles')
        .select('id, username')
        .eq('id', userId)
        .maybeSingle();

      if (!targetProfile) {
        return jsonResponse(404, { error: 'User account not found.' }, corsHeaders);
      }

      const { error: resetErr } = await supabaseAdmin.auth.admin.updateUserById(userId, {
        password: pw.value,
      });
      if (resetErr) {
        return jsonResponse(400, { error: resetErr.message }, corsHeaders);
      }

      await supabaseAdmin
        .from('profiles')
        .update({ must_change_password: true })
        .eq('id', userId);

      await writeAuditLog(supabaseAdmin, {
        actorUserId: callerProfile.id,
        actorUsername: callerProfile.username,
        action: 'password_reset',
        entityTable: 'profiles',
        entityId: targetProfile.id,
        oldValue: null,
        newValue: { username: targetProfile.username, must_change_password: true },
        reason: cleanText(payload.reason, 240) || 'Admin reset user password',
      });

      return jsonResponse(200, { ok: true }, corsHeaders);
    }

    // ------------------------------------------------------------------------
    // ACTION 4: set_active (Admin only)
    // ------------------------------------------------------------------------
    if (action === 'set_active') {
      const userId = cleanText(payload.userId, 64);
      if (!UUID_PATTERN.test(userId)) {
        return jsonResponse(400, { error: 'Valid user ID is required.' }, corsHeaders);
      }
      if (typeof payload.isActive !== 'boolean') {
        return jsonResponse(400, { error: 'isActive boolean is required.' }, corsHeaders);
      }
      if (userId === callerProfile.id && !payload.isActive) {
        return jsonResponse(
          400,
          { error: 'You cannot deactivate your own Admin account.' },
          corsHeaders
        );
      }

      const { data: targetProfile } = await supabaseAdmin
        .from('profiles')
        .select('id, username, is_active, employee_id')
        .eq('id', userId)
        .maybeSingle();

      if (!targetProfile) {
        return jsonResponse(404, { error: 'User account not found.' }, corsHeaders);
      }

      const { error: updProfErr } = await supabaseAdmin
        .from('profiles')
        .update({ is_active: payload.isActive })
        .eq('id', userId);

      if (updProfErr) {
        return jsonResponse(500, { error: updProfErr.message }, corsHeaders);
      }

      if (targetProfile.employee_id) {
        await supabaseAdmin
          .from('employees')
          .update({ is_active: payload.isActive })
          .eq('id', targetProfile.employee_id);
      }

      // Immediately block or restore sign-in inside Supabase Auth
      await supabaseAdmin.auth.admin.updateUserById(userId, {
        ban_duration: payload.isActive ? 'none' : '876000h',
      });

      await writeAuditLog(supabaseAdmin, {
        actorUserId: callerProfile.id,
        actorUsername: callerProfile.username,
        action: payload.isActive ? 'user_activated' : 'user_deactivated',
        entityTable: 'profiles',
        entityId: targetProfile.id,
        oldValue: { is_active: targetProfile.is_active },
        newValue: { is_active: payload.isActive },
        reason:
          cleanText(payload.reason, 240) ||
          (payload.isActive ? 'Admin reactivated account' : 'Admin deactivated account'),
      });

      return jsonResponse(200, { ok: true }, corsHeaders);
    }

    // ------------------------------------------------------------------------
    // ACTION 5: update_user (Admin only)
    // ------------------------------------------------------------------------
    if (action === 'update_user') {
      const userId = cleanText(payload.userId, 64);
      if (!UUID_PATTERN.test(userId)) {
        return jsonResponse(400, { error: 'Valid user ID is required.' }, corsHeaders);
      }

      const { data: targetProfile } = await supabaseAdmin
        .from('profiles')
        .select('id, username, full_name, role, assigned_site_id, employee_id')
        .eq('id', userId)
        .maybeSingle();

      if (!targetProfile) {
        return jsonResponse(404, { error: 'User account not found.' }, corsHeaders);
      }

      const nextFullName =
        payload.fullName !== undefined
          ? cleanText(payload.fullName, 120)
          : targetProfile.full_name;
      if (nextFullName.length < 2) {
        return jsonResponse(400, { error: 'Full name is required.' }, corsHeaders);
      }

      const nextRoleRaw =
        payload.role !== undefined ? cleanText(payload.role, 32) : targetProfile.role;
      if (!ALLOWED_ROLES.has(nextRoleRaw)) {
        return jsonResponse(400, { error: 'Invalid role selected.' }, corsHeaders);
      }
      const nextRole = nextRoleRaw as UserRole;

      if (userId === callerProfile.id && nextRole !== 'admin') {
        return jsonResponse(
          400,
          { error: 'You cannot remove your own Admin role.' },
          corsHeaders
        );
      }

      const nextAssignedSiteId =
        nextRole === 'branch_screen'
          ? cleanText(payload.assignedSiteId, 64) || targetProfile.assigned_site_id
          : null;

      if (
        nextRole === 'branch_screen' &&
        (!nextAssignedSiteId || !UUID_PATTERN.test(nextAssignedSiteId))
      ) {
        return jsonResponse(
          400,
          { error: 'Branch Screen accounts must be assigned to a site.' },
          corsHeaders
        );
      }

      const { error: updErr } = await supabaseAdmin
        .from('profiles')
        .update({
          full_name: nextFullName,
          role: nextRole,
          assigned_site_id: nextAssignedSiteId,
        })
        .eq('id', userId);

      if (updErr) {
        return jsonResponse(500, { error: updErr.message }, corsHeaders);
      }

      if (targetProfile.employee_id) {
        const empPatch: Record<string, unknown> = { full_name: nextFullName };
        const nextPrimarySite = cleanText(payload.primarySiteId, 64);
        if (nextPrimarySite && UUID_PATTERN.test(nextPrimarySite)) {
          empPatch.primary_site_id = nextPrimarySite;
        }
        await supabaseAdmin
          .from('employees')
          .update(empPatch)
          .eq('id', targetProfile.employee_id);
      }

      await writeAuditLog(supabaseAdmin, {
        actorUserId: callerProfile.id,
        actorUsername: callerProfile.username,
        action: 'user_updated',
        entityTable: 'profiles',
        entityId: targetProfile.id,
        oldValue: {
          full_name: targetProfile.full_name,
          role: targetProfile.role,
          assigned_site_id: targetProfile.assigned_site_id,
        },
        newValue: {
          full_name: nextFullName,
          role: nextRole,
          assigned_site_id: nextAssignedSiteId,
        },
        reason: cleanText(payload.reason, 240) || 'Admin updated account details',
      });

      return jsonResponse(200, { ok: true }, corsHeaders);
    }

    return jsonResponse(400, { error: `Unknown action: ${action || 'none'}` }, corsHeaders);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unexpected server error.';
    return jsonResponse(500, { error: message }, corsHeaders);
  }
});
