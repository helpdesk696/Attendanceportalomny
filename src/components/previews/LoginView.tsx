import { useState } from 'react';
import { Eye, EyeOff, Lock, ArrowRight } from 'lucide-react';
import { APP_NAME, APP_TIMEZONE, COMPANY_LOGO_PATH } from '../../lib/config';
import { useDubaiClock } from '../../hooks/useDubaiClock';

interface LoginViewProps {
  onPreviewSignIn: (role: 'admin' | 'employee' | 'branch') => void;
}

export function LoginView({ onPreviewSignIn }: LoginViewProps) {
  const { time, date } = useDubaiClock();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(
      'Live Supabase sign-in connects in Phase 3. Use the preview buttons below to inspect each workspace.'
    );
  };

  return (
    <div className="mx-auto w-full max-w-5xl px-4 sm:px-6 lg:px-8 py-10 lg:py-16">
      <div className="grid overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-[0_1px_3px_rgba(17,24,39,0.05)] lg:grid-cols-12">
        <div className="flex flex-col justify-between bg-[#111111] p-8 sm:p-10 lg:col-span-5 text-white">
          <div>
            <div className="inline-block rounded-xl bg-white px-4 py-2.5">
              <img
                src={COMPANY_LOGO_PATH}
                alt="Omnypark Management Services LLC"
                className="logo-crisp h-14 w-auto object-contain block"
              />
            </div>
            <h1 className="mt-10 text-2xl font-bold tracking-tight leading-tight text-balance">
              {APP_NAME}
            </h1>
            <p className="mt-3 text-sm leading-6 text-zinc-400">
              Sign in with the username and password assigned by your administrator.
              First-time users are prompted to choose a private password after login.
            </p>
          </div>

          <div className="mt-12 pt-6 border-t border-white/10">
            <p className="text-xs text-zinc-400">Reference time · {APP_TIMEZONE}</p>
            <p className="mt-1.5 font-mono text-2xl font-bold tracking-tight tabular-nums text-white">
              {time}
            </p>
            <p className="mt-1 text-xs text-zinc-500">{date}</p>
          </div>
        </div>

        <div className="p-8 sm:p-12 lg:col-span-7 flex flex-col justify-center bg-white">
          <div className="mx-auto w-full max-w-sm">
            <img
              src={COMPANY_LOGO_PATH}
              alt="Omnypark Management Services LLC"
              className="logo-crisp mb-6 h-12 w-auto object-contain block lg:hidden"
            />
            <h2 className="text-2xl font-bold tracking-tight text-zinc-950">
              Sign in
            </h2>
            <p className="mt-1.5 text-sm text-zinc-500">
              No email required. Enter your assigned username.
            </p>

            <form onSubmit={handleSubmit} className="mt-8 space-y-5">
              <div>
                <label
                  htmlFor="login-username"
                  className="block text-sm font-semibold text-zinc-800"
                >
                  Username
                </label>
                <input
                  id="login-username"
                  type="text"
                  autoComplete="username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="e.g. stewart.robles"
                  className="mt-1.5 block h-11 w-full rounded-lg border border-zinc-300 bg-white px-3.5 text-sm text-zinc-950 placeholder:text-zinc-400 focus:border-zinc-900 focus:outline-none transition-colors"
                />
              </div>

              <div>
                <label
                  htmlFor="login-password"
                  className="block text-sm font-semibold text-zinc-800"
                >
                  Password
                </label>
                <div className="relative mt-1.5">
                  <input
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    className="block h-11 w-full rounded-lg border border-zinc-300 bg-white pl-3.5 pr-11 text-sm text-zinc-950 placeholder:text-zinc-400 focus:border-zinc-900 focus:outline-none transition-colors"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute inset-y-0 right-0 flex w-11 items-center justify-center text-zinc-400 hover:text-zinc-800 cursor-pointer"
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <Eye className="h-4 w-4" aria-hidden="true" />
                    )}
                  </button>
                </div>
              </div>

              {notice && (
                <div className="rounded-lg border border-zinc-200 bg-zinc-50 px-3.5 py-2.5 text-xs leading-5 text-zinc-700">
                  {notice}
                </div>
              )}

              <button
                type="submit"
                className="flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-zinc-900 px-4 text-sm font-semibold text-white hover:bg-zinc-800 transition-colors cursor-pointer"
              >
                <span>Sign in</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </form>

            <div className="mt-8 pt-6 border-t border-zinc-100">
              <div className="flex items-center gap-2 text-xs text-zinc-500">
                <Lock className="h-3.5 w-3.5 text-zinc-400" aria-hidden="true" />
                <span>Public sign-up is disabled. Accounts are created by Admin.</span>
              </div>

              <div className="mt-4 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => onPreviewSignIn('admin')}
                  className="min-h-[36px] rounded-lg border border-zinc-200 px-3 py-1.5 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Admin / HR
                </button>
                <button
                  type="button"
                  onClick={() => onPreviewSignIn('employee')}
                  className="min-h-[36px] rounded-lg border border-zinc-200 px-3 py-1.5 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Employee
                </button>
                <button
                  type="button"
                  onClick={() => onPreviewSignIn('branch')}
                  className="min-h-[36px] rounded-lg border border-zinc-200 px-3 py-1.5 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Branch QR
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
