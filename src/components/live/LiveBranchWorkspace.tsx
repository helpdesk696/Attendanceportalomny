import { useEffect, useRef, useState } from 'react';
import { LogOut, Maximize2, Minimize2 } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useDubaiClock } from '../../hooks/useDubaiClock';
import { APP_TIMEZONE, COMPANY_LOGO_PATH } from '../../lib/config';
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

  // Keep branch display monitor awake where supported (Wake Lock API)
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
    <div className="min-h-screen bg-[#111111] text-white flex flex-col">
      <header className="flex items-center justify-between gap-4 px-6 sm:px-10 py-4 border-b border-white/10">
        <div className="rounded-xl bg-white px-4 py-2">
          <img
            src={COMPANY_LOGO_PATH}
            alt="Omnypark Management Services LLC"
            className="logo-crisp h-12 sm:h-14 w-auto object-contain block"
          />
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => void toggleFullscreen()}
            className="inline-flex items-center gap-2 rounded-lg border border-white/15 bg-white/5 px-3.5 py-2 text-xs font-semibold text-zinc-200 hover:bg-white/10 cursor-pointer"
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
            className="inline-flex items-center gap-2 rounded-lg border border-white/15 bg-white/5 px-3.5 py-2 text-xs font-semibold text-zinc-200 hover:bg-white/10 cursor-pointer"
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
            <span className="hidden sm:inline">Sign out</span>
          </button>
        </div>
      </header>

      <main className="flex-1 flex flex-col lg:flex-row items-center justify-center gap-10 lg:gap-16 px-6 py-10 max-w-6xl w-full mx-auto">
        <div className="text-center lg:text-left flex-1 max-w-md">
          <p className="text-xs font-semibold tracking-wider uppercase text-emerald-400">
            Branch Attendance Display
          </p>
          <h1 className="mt-2 text-4xl sm:text-5xl font-bold tracking-tight leading-tight">
            {siteName}
          </h1>
          <p className="mt-6 font-mono text-4xl sm:text-5xl font-bold tabular-nums tracking-tight text-white">
            {time}
          </p>
          <p className="mt-2 text-sm text-zinc-400">
            {date} · {APP_TIMEZONE}
          </p>
          <p className="mt-6 text-xs leading-5 text-zinc-500">
            Display locked to <strong className="text-zinc-300">{siteName}</strong> (
            <span className="font-mono">{profile?.username}</span>). The QR code refreshes
            automatically every 30 seconds and screenshots stop working once expired.
          </p>
        </div>

        <div className="flex-1 flex justify-center w-full">
          {profile?.assignedSiteId ? (
            <LiveQrCard siteId={profile.assignedSiteId} siteName={siteName} />
          ) : (
            <div className="rounded-2xl border border-white/10 bg-white/5 p-8 text-sm text-zinc-300">
              No site is assigned to this Branch Screen account. Contact Admin.
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
