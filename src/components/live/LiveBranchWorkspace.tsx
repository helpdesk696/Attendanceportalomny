import { useEffect, useRef, useState } from 'react';
import { LogOut, Maximize2, Minimize2 } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useDubaiClock } from '../../hooks/useDubaiClock';
import {
  APP_TIMEZONE,
  COMPANY_LOGO_PATH,
  LEGAL_COPYRIGHT_SHORT,
  LEGAL_TRADEMARK_NOTICE,
} from '../../lib/config';
import { supabase } from '../../lib/supabase';
import { LiveQrCard } from './LiveQrCard';

interface WakeLockSentinelLike {
  release: () => Promise<void>;
}

export function LiveBranchWorkspace() {
  const { profile, signOut } = useAuth();
  const { time, date } = useDubaiClock();
  const [siteName, setSiteName] = useState<string>('Assigned Site');
  const [isFullscreen, setIsFullscreen] = useState(false);
  const wakeLockRef = useRef<WakeLockSentinelLike | null>(null);

  useEffect(() => {
    let active = true;
    async function loadSite() {
      if (!supabase || !profile?.assignedSiteId) return;
      const { data } = await supabase
        .from('sites')
        .select('name')
        .eq('id', profile.assignedSiteId)
        .maybeSingle();
      if (active && data?.name) {
        setSiteName(data.name);
      }
    }
    void loadSite();
    return () => {
      active = false;
    };
  }, [profile?.assignedSiteId]);

  useEffect(() => {
    const requestWakeLock = async () => {
      try {
        const nav = navigator as Navigator & {
          wakeLock?: { request: (type: 'screen') => Promise<WakeLockSentinelLike> };
        };
        if (nav.wakeLock && document.visibilityState === 'visible') {
          wakeLockRef.current = await nav.wakeLock.request('screen');
        }
      } catch {
        // Wake Lock not supported or blocked by browser policy
      }
    };

    void requestWakeLock();
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        void requestWakeLock();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      if (wakeLockRef.current) {
        void wakeLockRef.current.release();
      }
    };
  }, []);

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // Ignore if iframe/browser blocks fullscreen
    }
  };

  return (
    <div className="arch-grid-dark min-h-screen text-white flex flex-col">
      <header className="flex items-center justify-between gap-4 px-6 sm:px-10 h-20 border-b border-white/10">
        <div className="rounded-lg bg-white px-4 py-2">
          <img
            src={COMPANY_LOGO_PATH}
            alt="Omnypark Management Services LLC"
            className="logo-crisp h-10 sm:h-11 w-auto object-contain block"
          />
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void toggleFullscreen()}
            className="inline-flex min-h-[38px] items-center gap-2 rounded-lg border border-white/15 bg-white/[0.04] px-3.5 py-2 text-xs font-semibold text-zinc-200 hover:bg-white/[0.09] transition-colors cursor-pointer"
          >
            {isFullscreen ? (
              <>
                <Minimize2 className="h-4 w-4" aria-hidden="true" />
                <span className="hidden sm:inline">Exit full screen</span>
              </>
            ) : (
              <>
                <Maximize2 className="h-4 w-4" aria-hidden="true" />
                <span className="hidden sm:inline">Full screen</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => void signOut()}
            className="inline-flex min-h-[38px] items-center gap-2 rounded-lg border border-white/15 bg-white/[0.04] px-3.5 py-2 text-xs font-semibold text-zinc-200 hover:bg-white/[0.09] transition-colors cursor-pointer"
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
            <span className="hidden sm:inline">Sign out</span>
          </button>
        </div>
      </header>

      <main className="flex-1 flex flex-col lg:flex-row items-center justify-center gap-12 lg:gap-20 px-6 py-12 max-w-6xl w-full mx-auto panel-enter">
        <div className="text-center lg:text-left flex-1 max-w-md">
          <p className="text-sm font-semibold text-emerald-400 tracking-[0.01em]">
            Branch attendance display
          </p>
          <h1 className="mt-2.5 text-4xl sm:text-5xl font-bold tracking-[-0.03em] leading-[1.08] text-balance">
            {siteName}
          </h1>

          <div className="mt-8 pt-7 border-t border-white/10">
            <p className="font-mono text-4xl sm:text-6xl font-bold tabular-nums tracking-[-0.03em] text-white">
              {time}
            </p>
            <p className="mt-2.5 text-sm text-zinc-400 tracking-[0.01em]">
              {date} · {APP_TIMEZONE}
            </p>
          </div>

          <p className="mt-8 text-xs leading-6 text-zinc-400 tracking-[0.01em]">
            Locked to <span className="text-zinc-200 font-semibold">{siteName}</span> ·{' '}
            <span className="font-mono text-zinc-300">{profile?.username}</span>. Codes
            rotate automatically every 30 seconds and expire after use.
          </p>
        </div>

        <div className="flex-1 flex justify-center w-full">
          {profile?.assignedSiteId ? (
            <LiveQrCard siteId={profile.assignedSiteId} siteName={siteName} />
          ) : (
            <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-8 text-sm text-zinc-300">
              No site is assigned to this Branch Screen account. Contact Admin.
            </div>
          )}
        </div>
      </main>

      <footer className="border-t border-white/10 px-6 sm:px-10 py-3.5 flex flex-col sm:flex-row items-center justify-between gap-1 text-[11px] text-zinc-500">
        <span>{LEGAL_COPYRIGHT_SHORT}</span>
        <span className="text-center sm:text-right">{LEGAL_TRADEMARK_NOTICE}</span>
      </footer>
    </div>
  );
}
