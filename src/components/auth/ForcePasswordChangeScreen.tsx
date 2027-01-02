import { useState } from 'react';
import { CheckCircle2, Eye, EyeOff, KeyRound, Loader2, LogOut } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { COMPANY_LOGO_PATH, LEGAL_COPYRIGHT_SHORT, ROLE_LABELS } from '../../lib/config';

export function ForcePasswordChangeScreen() {
  const { profile, changeOwnPassword, signOut } = useAuth();
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPasswords, setShowPasswords] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const hasLength = newPassword.length >= 8;
  const hasLetter = /[A-Za-z]/.test(newPassword);
  const hasNumber = /[0-9]/.test(newPassword);
  const matches = newPassword.length > 0 && newPassword === confirmPassword;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!hasLength || !hasLetter || !hasNumber) {
      setError('Use at least 8 characters with both a letter and a number.');
      return;
    }
    if (!matches) {
      setError('Passwords do not match.');
      return;
    }

    setSubmitting(true);
    const result = await changeOwnPassword(newPassword);
    setSubmitting(false);

    if (!result.ok) {
      setError(result.error);
    }
  };

  return (
    <div className="min-h-screen bg-[#f7f7f5] flex flex-col justify-center px-4 sm:px-6 py-10">
      <div className="mx-auto w-full max-w-md rounded-2xl border border-zinc-200/90 bg-white overflow-hidden panel-enter">
        <div className="flex items-center justify-between gap-4 px-8 py-5 border-b border-zinc-100">
          <img
            src={COMPANY_LOGO_PATH}
            alt="Omnypark Management Services LLC"
            className="logo-crisp h-10 w-auto object-contain block"
          />
          <button
            type="button"
            onClick={() => void signOut()}
            className="ui-btn-secondary min-h-[34px] px-3 py-1.5"
          >
            <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Sign out</span>
          </button>
        </div>

        <div className="p-8">
          <div className="flex items-center gap-2 text-emerald-700">
            <KeyRound className="h-4 w-4" aria-hidden="true" />
            <span className="text-xs font-semibold">First-login security step</span>
          </div>

          <h1 className="mt-2.5 text-2xl font-bold tracking-[-0.025em] text-zinc-950">
            Set your private password
          </h1>
          <p className="mt-2 text-sm leading-6 text-zinc-500">
            Welcome, <strong className="text-zinc-900">{profile?.fullName}</strong> ·{' '}
            <span className="font-mono text-xs text-zinc-700">{profile?.username}</span> ·{' '}
            {profile ? ROLE_LABELS[profile.role] : ''}.
          </p>

          <form onSubmit={handleSubmit} className="mt-7 space-y-5">
            <div>
              <label
                htmlFor="new-password"
                className="block text-xs font-semibold text-zinc-800"
              >
                New password
              </label>
              <div className="relative mt-1.5">
                <input
                  id="new-password"
                  type={showPasswords ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="At least 8 characters"
                  disabled={submitting}
                  className="block h-11 w-full rounded-lg border border-zinc-300/90 bg-white pl-3.5 pr-11 text-sm text-zinc-950 placeholder:text-zinc-400 hover:border-zinc-400 focus:border-zinc-950 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPasswords((prev) => !prev)}
                  aria-label={showPasswords ? 'Hide passwords' : 'Show passwords'}
                  className="absolute inset-y-0 right-0 flex w-11 items-center justify-center text-zinc-400 hover:text-zinc-900 cursor-pointer"
                >
                  {showPasswords ? (
                    <EyeOff className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Eye className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>

            <div>
              <label
                htmlFor="confirm-password"
                className="block text-xs font-semibold text-zinc-800"
              >
                Confirm new password
              </label>
              <input
                id="confirm-password"
                type={showPasswords ? 'text' : 'password'}
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter your new password"
                disabled={submitting}
                className="mt-1.5 block h-11 w-full rounded-lg border border-zinc-300/90 bg-white px-3.5 text-sm text-zinc-950 placeholder:text-zinc-400 hover:border-zinc-400 focus:border-zinc-950 focus:outline-none"
              />
            </div>

            <div className="pt-3 border-t border-zinc-100 space-y-2 text-xs">
              {[
                { ok: hasLength, label: 'At least 8 characters' },
                { ok: hasLetter && hasNumber, label: 'Contains a letter and a number' },
                { ok: matches, label: 'Both password fields match' },
              ].map((rule) => (
                <div
                  key={rule.label}
                  className={`flex items-center gap-2 transition-colors ${
                    rule.ok ? 'text-emerald-700 font-semibold' : 'text-zinc-500'
                  }`}
                >
                  <CheckCircle2
                    className={`h-3.5 w-3.5 shrink-0 transition-colors ${
                      rule.ok ? 'text-emerald-600' : 'text-zinc-300'
                    }`}
                    aria-hidden="true"
                  />
                  <span>{rule.label}</span>
                </div>
              ))}
            </div>

            {error && (
              <div
                role="alert"
                className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs leading-5 font-medium text-red-800"
              >
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="ui-btn-primary w-full h-11 text-sm"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  <span>Updating password…</span>
                </>
              ) : (
                <span>Save password &amp; continue</span>
              )}
            </button>
          </form>
        </div>
      </div>

      <p className="mt-5 text-center text-[11px] text-zinc-500">
        {LEGAL_COPYRIGHT_SHORT}
      </p>
    </div>
  );
}
