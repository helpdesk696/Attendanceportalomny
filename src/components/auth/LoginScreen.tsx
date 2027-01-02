import { useState } from 'react';
import { ArrowRight, Eye, EyeOff, Loader2, Lock } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useDubaiClock } from '../../hooks/useDubaiClock';
import {
  APP_NAME,
  APP_TIMEZONE,
  COMPANY_LOGO_PATH,
  LEGAL_COPYRIGHT_SHORT,
  LEGAL_TRADEMARK_NOTICE,
} from '../../lib/config';

interface LoginScreenProps {
  onOpenPreview?: () => void;
}

export function LoginScreen({ onOpenPreview }: LoginScreenProps) {
  const { signInWithUsername, authError, isConfigured } = useAuth();
  const { time, date } = useDubaiClock();

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const displayError = localError ?? authError;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);

    if (!isConfigured) {
      setLocalError(
        'Supabase keys are not configured in this build yet. Add VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY to enable live sign-in.'
      );
      return;
    }

    setSubmitting(true);
    const result = await signInWithUsername(username, password);
    setSubmitting(false);

    if (!result.ok) {
      setLocalError(result.error);
      return;
    }
    setPassword('');
  };

  return (
    <div className="min-h-screen bg-[#f7f7f5] flex flex-col justify-center px-4 sm:px-6 lg:px-8 py-10">
      <div className="mx-auto w-full max-w-5xl panel-enter">
        <div className="grid overflow-hidden rounded-2xl border border-zinc-200/90 bg-white lg:grid-cols-12">
          <div className="arch-grid-dark relative flex flex-col justify-between p-8 sm:p-11 lg:col-span-5 text-white lg:border-r lg:border-zinc-900">
            <div>
              <div className="inline-block rounded-lg bg-white px-4 py-2.5">
                <img
                  src={COMPANY_LOGO_PATH}
                  alt="Omnypark Management Services LLC"
                  className="logo-crisp h-12 sm:h-14 w-auto object-contain block"
                />
              </div>

              <h1 className="mt-12 text-[28px] sm:text-3xl font-bold tracking-[-0.03em] leading-[1.12] text-balance">
                {APP_NAME}
              </h1>
              <p className="mt-4 text-sm leading-6 text-zinc-400 tracking-[0.01em] max-w-xs">
                Use the username and password issued by your administrator. New accounts
                set a private password immediately after signing in.
              </p>
            </div>

            <div className="mt-14 pt-6 border-t border-white/10">
              <div className="flex items-center justify-between text-xs text-zinc-400 tracking-[0.01em]">
                <span>Local time</span>
                <span className="font-mono text-[11px] text-zinc-500">{APP_TIMEZONE}</span>
              </div>
              <p className="mt-2 font-mono text-3xl font-bold tracking-[-0.02em] tabular-nums text-white">
                {time}
              </p>
              <p className="mt-1.5 text-xs text-zinc-500 tracking-[0.01em]">{date}</p>
            </div>
          </div>

          <div className="p-8 sm:p-12 lg:p-14 lg:col-span-7 flex flex-col justify-center bg-white">
            <div className="mx-auto w-full max-w-sm">
              <img
                src={COMPANY_LOGO_PATH}
                alt="Omnypark Management Services LLC"
                className="logo-crisp mb-7 h-11 w-auto object-contain block lg:hidden"
              />

              <p className="text-xs font-semibold text-emerald-700">Staff &amp; Operations</p>
              <h2 className="mt-1.5 text-2xl sm:text-[26px] font-bold tracking-[-0.025em] text-zinc-950">
                Sign in to your account
              </h2>
              <p className="mt-2 text-sm text-zinc-500">
                Enter your assigned username — no email address required.
              </p>

              <form onSubmit={handleSubmit} className="mt-9 space-y-5">
                <div>
                  <label
                    htmlFor="auth-username"
                    className="block text-xs font-semibold text-zinc-800"
                  >
                    Username
                  </label>
                  <input
                    id="auth-username"
                    type="text"
                    autoComplete="username"
                    autoCapitalize="none"
                    autoCorrect="off"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="e.g. admin or stewart.robles"
                    disabled={submitting}
                    className="mt-1.5 block h-11 w-full rounded-lg border border-zinc-300/90 bg-white px-3.5 text-sm text-zinc-950 placeholder:text-zinc-400 hover:border-zinc-400 focus:border-zinc-950 focus:outline-none disabled:bg-zinc-50"
                  />
                </div>

                <div>
                  <label
                    htmlFor="auth-password"
                    className="block text-xs font-semibold text-zinc-800"
                  >
                    Password
                  </label>
                  <div className="relative mt-1.5">
                    <input
                      id="auth-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="current-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter your password"
                      disabled={submitting}
                      className="block h-11 w-full rounded-lg border border-zinc-300/90 bg-white pl-3.5 pr-11 text-sm text-zinc-950 placeholder:text-zinc-400 hover:border-zinc-400 focus:border-zinc-950 focus:outline-none disabled:bg-zinc-50"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute inset-y-0 right-0 flex w-11 items-center justify-center text-zinc-400 hover:text-zinc-900 transition-colors cursor-pointer"
                    >
                      {showPassword ? (
                        <EyeOff className="h-4 w-4" aria-hidden="true" />
                      ) : (
                        <Eye className="h-4 w-4" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                </div>

                {displayError && (
                  <div
                    role="alert"
                    className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs leading-5 font-medium text-red-800"
                  >
                    {displayError}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-zinc-950 px-4 text-sm font-semibold text-white hover:bg-zinc-800 active:scale-[0.985] transition-[background-color,transform] duration-150 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                      <span>Signing in…</span>
                    </>
                  ) : (
                    <>
                      <span>Sign in</span>
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </>
                  )}
                </button>
              </form>

              <div className="mt-9 pt-6 border-t border-zinc-200/80 space-y-4">
                <div className="flex items-start gap-2.5 text-xs leading-5 text-zinc-500">
                  <Lock className="h-3.5 w-3.5 text-zinc-400 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>Public sign-up is disabled. Accounts are issued by Admin.</span>
                </div>

                {onOpenPreview && (
                  <button
                    type="button"
                    onClick={onOpenPreview}
                    className="ui-btn-secondary w-full min-h-[40px]"
                  >
                    Browse UI preview instead
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>

        <footer className="mt-6 text-center space-y-1 text-[11px] leading-5 text-zinc-500">
          <p className="font-medium text-zinc-600">{LEGAL_COPYRIGHT_SHORT}</p>
          <p>{LEGAL_TRADEMARK_NOTICE}</p>
        </footer>
      </div>
    </div>
  );
}
