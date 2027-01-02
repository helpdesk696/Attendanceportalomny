import { useState } from 'react';
import { Check, Circle, Loader2 } from 'lucide-react';
import { ForcePasswordChangeScreen } from './components/auth/ForcePasswordChangeScreen';
import { LoginScreen } from './components/auth/LoginScreen';
import { LiveAdminWorkspace } from './components/live/LiveAdminWorkspace';
import { LiveBranchWorkspace } from './components/live/LiveBranchWorkspace';
import { LiveEmployeeWorkspace } from './components/live/LiveEmployeeWorkspace';
import { AdminDashboardView } from './components/previews/AdminDashboardView';
import { BranchQrView } from './components/previews/BranchQrView';
import { EmployeeAppView } from './components/previews/EmployeeAppView';
import { RolePreview } from './components/RolePreview';
import { AuthProvider, useAuth } from './context/AuthContext';
import { OfflineIndicator } from './components/common/OfflineIndicator';
import {
  APP_NAME,
  APP_TIMEZONE,
  BUILD_PHASES,
  COMPANY_LOGO_PATH,
  LEGAL_COPYRIGHT_SHORT,
  LEGAL_TRADEMARK_NOTICE,
} from './lib/config';
import { isSupabaseConfigured } from './lib/supabase';

type PreviewView = 'admin' | 'employee' | 'branch' | 'login' | 'setup';

function PreviewShell() {
  const [view, setView] = useState<PreviewView>('admin');

  const navItems: Array<{ id: PreviewView; label: string }> = [
    { id: 'admin', label: 'Admin / HR' },
    { id: 'employee', label: 'Employee' },
    { id: 'branch', label: 'Branch QR' },
    { id: 'setup', label: 'Setup' },
  ];

  if (view === 'login') {
    return <LoginScreen onOpenPreview={() => setView('admin')} />;
  }

  return (
    <div className="min-h-screen bg-[#f8f9fa] text-zinc-900 flex flex-col">
      <header className="sticky top-0 z-30 bg-white border-b border-zinc-200">
        <div className="mx-auto flex h-18 max-w-[1440px] items-center justify-between gap-8 px-4 sm:px-6 lg:px-8">
          <button
            type="button"
            onClick={() => setView('admin')}
            aria-label={APP_NAME}
            className="flex items-center shrink-0 cursor-pointer"
          >
            <img
              src={COMPANY_LOGO_PATH}
              alt="Omnypark Management Services LLC"
              className="logo-crisp h-11 sm:h-12 w-auto object-contain block"
            />
          </button>

          <nav
            className="hidden sm:flex items-center gap-1 text-sm font-medium"
            aria-label="Workspace views"
          >
            {navItems.map((item) => {
              const active = view === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setView(item.id)}
                  className={`min-h-[38px] rounded-lg px-3.5 py-2 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    active
                      ? 'bg-zinc-100 text-zinc-950 font-semibold'
                      : 'text-zinc-600 hover:text-zinc-950 hover:bg-zinc-50'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          <button
            type="button"
            onClick={() => setView('login')}
            className="min-h-[40px] rounded-lg bg-zinc-900 px-4 py-2 text-sm font-semibold text-white hover:bg-zinc-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Sign In
          </button>
        </div>

        <nav
          className="flex sm:hidden items-center gap-1.5 overflow-x-auto border-t border-zinc-100 px-3 py-2 bg-zinc-50"
          aria-label="Mobile workspace views"
        >
          {navItems.map((item) => {
            const active = view === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setView(item.id)}
                className={`min-h-[36px] rounded-md px-3 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  active ? 'bg-zinc-900 text-white' : 'text-zinc-700 bg-white border border-zinc-200'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>
      </header>

      <main className="flex-1">
        {view === 'admin' && <AdminDashboardView />}
        {view === 'employee' && <EmployeeAppView />}
        {view === 'branch' && <BranchQrView />}
        {view === 'setup' && (
          <div className="mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-8 py-8">
            <div className="rounded-xl border border-zinc-200 bg-white p-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h1 className="text-xl font-bold tracking-tight text-zinc-950">
                  Phase 3 Ready · Add Supabase keys to activate live login
                </h1>
                <p className="mt-1 text-sm text-zinc-600">
                  Supabase connection:{' '}
                  <span className="font-semibold text-zinc-900">
                    {isSupabaseConfigured ? 'Configured' : 'Pending VITE_SUPABASE keys'}
                  </span>{' '}
                  · Time zone: {APP_TIMEZONE}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setView('login')}
                className="min-h-[40px] rounded-lg bg-zinc-900 px-4 py-2 text-sm font-semibold text-white hover:bg-zinc-800 whitespace-nowrap shrink-0 cursor-pointer"
              >
                Open Sign In
              </button>
            </div>

            <RolePreview />

            <section className="py-10 border-t border-zinc-200">
              <h2 className="text-xl font-bold tracking-tight text-zinc-950">
                Build Roadmap
              </h2>
              <p className="mt-2 text-sm text-zinc-600">
                Complete the Phase 3 Supabase setup checklist and reply{' '}
                <span className="font-mono font-semibold text-zinc-950">next</span> to start
                Phase 4.
              </p>

              <div className="mt-6 divide-y divide-zinc-100 border border-zinc-200 bg-white rounded-xl overflow-hidden">
                {BUILD_PHASES.map((phase) => {
                  const isDone = phase.status === 'done';
                  const isCurrent = phase.status === 'current';
                  return (
                    <div
                      key={phase.number}
                      className="grid gap-2 px-6 py-4 sm:grid-cols-12 sm:items-center sm:gap-6"
                    >
                      <div className="sm:col-span-5 flex items-center gap-3">
                        {isDone ? (
                          <Check className="h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
                        ) : isCurrent ? (
                          <Circle className="h-3.5 w-3.5 shrink-0 text-zinc-900" aria-hidden="true" />
                        ) : (
                          <Circle className="h-3.5 w-3.5 shrink-0 text-zinc-300" aria-hidden="true" />
                        )}
                        <span className="font-mono text-xs text-zinc-500 tabular-nums whitespace-nowrap">
                          Phase {phase.number}
                        </span>
                        <span className="text-sm font-semibold text-zinc-900">
                          {phase.title}
                        </span>
                      </div>
                      <p className="sm:col-span-5 text-sm text-zinc-600">{phase.summary}</p>
                      <div className="sm:col-span-2 sm:text-right text-xs font-semibold whitespace-nowrap">
                        {isDone ? (
                          <span className="text-emerald-700">Done</span>
                        ) : isCurrent ? (
                          <span className="text-zinc-900">In progress</span>
                        ) : (
                          <span className="text-zinc-400">Planned</span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          </div>
        )}
      </main>

      <footer className="border-t border-zinc-200 bg-white">
        <div className="mx-auto flex max-w-[1440px] flex-col gap-1 px-4 sm:px-6 lg:px-8 py-4 text-[11px] text-zinc-500 sm:flex-row sm:items-center sm:justify-between">
          <span>{LEGAL_COPYRIGHT_SHORT}</span>
          <span>{LEGAL_TRADEMARK_NOTICE}</span>
        </div>
      </footer>
    </div>
  );
}

function AppRouter() {
  const { loading, profile, isConfigured } = useAuth();

  if (!isConfigured) {
    return <PreviewShell />;
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-[#f8f9fa] flex flex-col items-center justify-center gap-3 text-zinc-600">
        <img
          src={COMPANY_LOGO_PATH}
          alt="Omnypark Management Services LLC"
          className="logo-crisp h-12 w-auto object-contain block mb-2"
        />
        <Loader2 className="h-5 w-5 animate-spin text-zinc-500" aria-hidden="true" />
        <p className="text-sm font-medium">Loading Omnypark Attendance…</p>
      </div>
    );
  }

  if (!profile) {
    return <LoginScreen />;
  }

  if (profile.mustChangePassword) {
    return <ForcePasswordChangeScreen />;
  }

  if (profile.role === 'branch_screen') {
    return <LiveBranchWorkspace />;
  }

  if (profile.role === 'employee') {
    return <LiveEmployeeWorkspace />;
  }

  return <LiveAdminWorkspace />;
}

export default function App() {
  return (
    <AuthProvider>
      <AppRouter />
      <OfflineIndicator />
    </AuthProvider>
  );
}
