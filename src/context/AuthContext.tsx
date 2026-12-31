import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import type { Session } from '@supabase/supabase-js';
import { usernameToInternalEmail } from '../lib/config';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import type { Profile, UserRole } from '../types/attendance';

export interface ManageUsersPayload {
  action:
    | 'change_own_password'
    | 'create_user'
    | 'reset_password'
    | 'set_active'
    | 'update_user';
  [key: string]: unknown;
}

export interface ManageUsersResult {
  ok?: boolean;
  error?: string;
  profile?: {
    id: string;
    username: string;
    full_name: string;
    role: UserRole;
    employee_id: string | null;
    assigned_site_id: string | null;
    must_change_password: boolean;
    is_active: boolean;
  };
}

interface AuthContextValue {
  session: Session | null;
  profile: Profile | null;
  loading: boolean;
  authError: string | null;
  isConfigured: boolean;
  signInWithUsername: (
    username: string,
    password: string
  ) => Promise<{ ok: true } | { ok: false; error: string }>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  invokeManageUsers: (
    payload: ManageUsersPayload
  ) => Promise<{ ok: true; data: ManageUsersResult } | { ok: false; error: string }>;
  changeOwnPassword: (
    newPassword: string
  ) => Promise<{ ok: true } | { ok: false; error: string }>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function mapProfileRow(row: {
  id: string;
  username: string;
  full_name: string;
  role: UserRole;
  employee_id: string | null;
  assigned_site_id: string | null;
  must_change_password: boolean;
  is_active: boolean;
}): Profile {
  return {
    id: row.id,
    username: row.username,
    fullName: row.full_name,
    role: row.role,
    employeeId: row.employee_id,
    assignedSiteId: row.assigned_site_id,
    mustChangePassword: row.must_change_password,
    isActive: row.is_active,
  };
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState<boolean>(isSupabaseConfigured);
  const [authError, setAuthError] = useState<string | null>(null);
  const activeUserIdRef = useRef<string | null>(null);

  const loadProfileForUser = useCallback(async (userId: string) => {
    if (!supabase) return null;
    const { data, error } = await supabase
      .from('profiles')
      .select(
        'id, username, full_name, role, employee_id, assigned_site_id, must_change_password, is_active'
      )
      .eq('id', userId)
      .maybeSingle();

    if (error) {
      throw new Error(error.message);
    }
    if (!data) {
      throw new Error(
        'Your login exists, but no Omnypark profile is linked yet. Contact Admin.'
      );
    }
    const mapped = mapProfileRow(data);
    if (!mapped.isActive) {
      throw new Error('Your account has been deactivated. Contact Admin.');
    }
    return mapped;
  }, []);

  const syncSession = useCallback(
    async (nextSession: Session | null) => {
      if (!supabase) {
        setSession(null);
        setProfile(null);
        setLoading(false);
        return;
      }

      if (!nextSession?.user) {
        activeUserIdRef.current = null;
        setSession(null);
        setProfile(null);
        setLoading(false);
        return;
      }

      activeUserIdRef.current = nextSession.user.id;
      setSession(nextSession);

      try {
        const nextProfile = await loadProfileForUser(nextSession.user.id);
        if (activeUserIdRef.current === nextSession.user.id) {
          setProfile(nextProfile);
          setAuthError(null);
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unable to load your profile.';
        setAuthError(msg);
        setProfile(null);
        setSession(null);
        await supabase.auth.signOut();
      } finally {
        setLoading(false);
      }
    },
    [loadProfileForUser]
  );

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) {
      setLoading(false);
      return;
    }

    let mounted = true;
    supabase.auth.getSession().then(({ data }) => {
      if (!mounted) return;
      void syncSession(data.session);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!mounted) return;
      void syncSession(nextSession);
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, [syncSession]);

  const signInWithUsername = useCallback(
    async (
      username: string,
      password: string
    ): Promise<{ ok: true } | { ok: false; error: string }> => {
      if (!supabase) {
        return { ok: false, error: 'Supabase is not configured yet.' };
      }
      const cleanUsername = username.trim().toLowerCase();
      if (!cleanUsername) {
        return { ok: false, error: 'Enter your username.' };
      }
      if (!password) {
        return { ok: false, error: 'Enter your password.' };
      }

      setAuthError(null);
      const email = cleanUsername.includes('@')
        ? cleanUsername
        : usernameToInternalEmail(cleanUsername);

      const { data, error } = await supabase.auth.signInWithPassword({
        email,
        password,
      });

      if (error || !data.session) {
        const rawMsg = error?.message ?? '';
        const lower = rawMsg.toLowerCase();
        let friendly = 'Invalid username or password.';
        if (lower.includes('banned')) {
          friendly = 'Your account has been deactivated. Contact Admin.';
        } else if (lower.includes('email not confirmed')) {
          friendly = 'Account email is not confirmed in Supabase yet.';
        } else if (lower.includes('invalid login credentials')) {
          friendly = 'Invalid username or password.';
        } else if (rawMsg) {
          friendly = `Sign-in error: ${rawMsg}`;
        }
        setAuthError(friendly);
        return { ok: false, error: friendly };
      }

      try {
        const loadedProfile = await loadProfileForUser(data.session.user.id);
        setSession(data.session);
        setProfile(loadedProfile);
        return { ok: true };
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unable to load your profile.';
        await supabase.auth.signOut();
        setSession(null);
        setProfile(null);
        setAuthError(msg);
        return { ok: false, error: msg };
      }
    },
    [loadProfileForUser]
  );

  const signOut = useCallback(async () => {
    setAuthError(null);
    activeUserIdRef.current = null;
    if (supabase) {
      await supabase.auth.signOut();
    }
    setSession(null);
    setProfile(null);
  }, []);

  const refreshProfile = useCallback(async () => {
    if (!supabase || !session?.user) return;
    try {
      const next = await loadProfileForUser(session.user.id);
      setProfile(next);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to refresh profile.';
      setAuthError(msg);
    }
  }, [loadProfileForUser, session?.user]);

  const invokeManageUsers = useCallback(
    async (
      payload: ManageUsersPayload
    ): Promise<{ ok: true; data: ManageUsersResult } | { ok: false; error: string }> => {
      if (!supabase) {
        return { ok: false, error: 'Supabase is not configured yet.' };
      }
      const { data, error } = await supabase.functions.invoke<ManageUsersResult>(
        'manage-users',
        {
          body: payload,
        }
      );

      if (error) {
        let message = error.message || 'Server request failed.';
        // Extract JSON error body returned by Edge Function when available
        const ctx = (error as { context?: Response }).context;
        if (ctx && typeof ctx.json === 'function') {
          try {
            const parsed = (await ctx.json()) as { error?: string };
            if (parsed?.error) message = parsed.error;
          } catch {
            // Keep default message
          }
        }
        if (message.toLowerCase().includes('failed to send a request')) {
          message =
            'Could not reach the "manage-users" Edge Function in Supabase. Check that it is deployed under the exact name "manage-users" with "Verify JWT with legacy secret" turned OFF.';
        }
        return { ok: false, error: message };
      }

      if (data?.error) {
        return { ok: false, error: data.error };
      }

      return { ok: true, data: data ?? { ok: true } };
    },
    []
  );

  const changeOwnPassword = useCallback(
    async (
      newPassword: string
    ): Promise<{ ok: true } | { ok: false; error: string }> => {
      if (!supabase || !profile) {
        return { ok: false, error: 'You must be signed in.' };
      }

      const res = await invokeManageUsers({
        action: 'change_own_password',
        newPassword,
      });
      if (!res.ok) return res;

      // Refresh auth session cleanly with the new password so JWT stays fresh
      const email = usernameToInternalEmail(profile.username);
      const { data: reauthData } = await supabase.auth.signInWithPassword({
        email,
        password: newPassword,
      });
      if (reauthData?.session) {
        setSession(reauthData.session);
      }

      await refreshProfile();
      return { ok: true };
    },
    [invokeManageUsers, profile, refreshProfile]
  );

  return (
    <AuthContext.Provider
      value={{
        session,
        profile,
        loading,
        authError,
        isConfigured: isSupabaseConfigured,
        signInWithUsername,
        signOut,
        refreshProfile,
        invokeManageUsers,
        changeOwnPassword,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider.');
  }
  return ctx;
}
