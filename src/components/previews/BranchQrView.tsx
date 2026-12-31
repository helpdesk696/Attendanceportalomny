import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Grid2X2, Maximize2, Monitor } from 'lucide-react';
import { SEED_SITES } from '../../data/seedCatalog';
import { APP_NAME, APP_TIMEZONE, COMPANY_LOGO_PATH } from '../../lib/config';
import { useDubaiClock } from '../../hooks/useDubaiClock';

const REFRESH_SECONDS = 30;

export function BranchQrView() {
  const { time, date } = useDubaiClock();
  const [siteId, setSiteId] = useState(SEED_SITES[0].id);
  const [viewMode, setViewMode] = useState<'single' | 'all'>('single');
  const [secondsLeft, setSecondsLeft] = useState(REFRESH_SECONDS);
  const [cycle, setCycle] = useState(1);
  const [qrMap, setQrMap] = useState<Record<string, string>>({});

  const site = SEED_SITES.find((s) => s.id === siteId) ?? SEED_SITES[0];

  useEffect(() => {
    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setCycle((c) => c + 1);
          return REFRESH_SECONDS;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    // Visual layout preview only (non-secret). Real HMAC-signed tokens per site arrive in Phase 4.
    let cancelled = false;
    Promise.all(
      SEED_SITES.map(async (item) => {
        const previewPayload = `OMNYPARK-PREVIEW|SITE:${item.id}|CYCLE:${cycle}`;
        const url = await QRCode.toDataURL(previewPayload, {
          width: 480,
          margin: 2,
          color: {
            dark: '#111827',
            light: '#ffffff',
          },
          errorCorrectionLevel: 'M',
        });
        return [item.id, url] as const;
      })
    )
      .then((entries) => {
        if (!cancelled) {
          setQrMap(Object.fromEntries(entries));
        }
      })
      .catch(() => {
        if (!cancelled) setQrMap({});
      });

    return () => {
      cancelled = true;
    };
  }, [cycle]);

  const progressPct = (secondsLeft / REFRESH_SECONDS) * 100;

  const handleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  };

  return (
    <div className="mx-auto w-full max-w-[1440px] px-4 sm:px-6 lg:px-8 py-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-sm font-medium text-zinc-700">
          <Monitor className="h-4 w-4 text-zinc-400 shrink-0" aria-hidden="true" />
          <span>Every site has its own unique QR code and login</span>
        </div>

        <div className="inline-flex rounded-lg bg-white border border-zinc-200 p-1">
          <button
            type="button"
            onClick={() => setViewMode('single')}
            className={`min-h-[34px] inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold whitespace-nowrap cursor-pointer ${
              viewMode === 'single'
                ? 'bg-zinc-900 text-white'
                : 'text-zinc-600 hover:bg-zinc-50'
            }`}
          >
            <Monitor className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Single kiosk</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode('all')}
            className={`min-h-[34px] inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold whitespace-nowrap cursor-pointer ${
              viewMode === 'all'
                ? 'bg-zinc-900 text-white'
                : 'text-zinc-600 hover:bg-zinc-50'
            }`}
          >
            <Grid2X2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>All 4 sites QR</span>
          </button>
        </div>
      </div>

      {viewMode === 'single' && (
        <>
          <div className="flex flex-wrap gap-2">
            {SEED_SITES.map((item) => {
              const active = item.id === siteId;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setSiteId(item.id);
                    setSecondsLeft(REFRESH_SECONDS);
                    setCycle((c) => c + 1);
                  }}
                  className={`min-h-[38px] inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer border ${
                    active
                      ? 'bg-zinc-900 text-white border-zinc-900'
                      : 'bg-white text-zinc-700 border-zinc-200 hover:bg-zinc-50'
                  }`}
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${item.dotColorClass}`}
                    aria-hidden="true"
                  />
                  <span>{item.name}</span>
                </button>
              );
            })}
          </div>

          <section className="rounded-2xl bg-[#111111] text-white px-6 py-10 sm:px-12 sm:py-12">
            <div className="flex flex-col gap-10 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex-1 max-w-xl">
                <div className="inline-block rounded-xl bg-white px-5 py-3">
                  <img
                    src={COMPANY_LOGO_PATH}
                    alt="Omnypark Management Services LLC"
                    className="logo-crisp h-14 sm:h-16 w-auto object-contain block"
                  />
                </div>
                <p className="mt-6 text-sm text-zinc-400">
                  {APP_NAME} · Dedicated site display
                </p>
                <h1 className="mt-2 text-4xl sm:text-5xl font-bold tracking-tight leading-tight text-white">
                  {site.name}
                </h1>

                <div className="mt-8">
                  <p className="font-mono text-5xl sm:text-6xl font-bold tracking-tight tabular-nums text-white">
                    {time}
                  </p>
                  <p className="mt-2 text-sm text-zinc-400">
                    {date} · {APP_TIMEZONE}
                  </p>
                </div>

                <div className="mt-8 max-w-sm">
                  <div className="flex items-center justify-between text-xs text-zinc-300">
                    <span>Next QR refresh</span>
                    <span className="font-mono font-semibold text-white tabular-nums">
                      {secondsLeft}s
                    </span>
                  </div>
                  <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                    <div
                      className="h-full bg-emerald-500 transition-[width] duration-1000 ease-linear"
                      style={{ width: `${progressPct}%` }}
                    />
                  </div>
                  <p className="mt-3 text-xs leading-5 text-zinc-400">
                    This QR works exclusively for <strong className="text-zinc-200">{site.name}</strong>.
                    Live signed HMAC tokens (valid 45s) connect in Phase 4.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={handleFullscreen}
                  className="mt-8 min-h-[42px] inline-flex items-center gap-2 rounded-lg bg-white/10 border border-white/15 px-4 py-2 text-xs font-semibold text-white hover:bg-white/15 transition-colors cursor-pointer"
                >
                  <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Toggle full screen</span>
                </button>
              </div>

              <div className="flex flex-col items-center">
                <div className="rounded-2xl bg-white p-6">
                  {qrMap[site.id] ? (
                    <img
                      src={qrMap[site.id]}
                      alt={`Unique QR code for ${site.name}`}
                      className="h-64 w-64 sm:h-76 sm:w-76 block"
                    />
                  ) : (
                    <div className="h-64 w-64 sm:h-76 sm:w-76 flex items-center justify-center text-sm text-zinc-400">
                      Generating QR…
                    </div>
                  )}
                </div>
                <p className="mt-4 text-xs font-medium text-zinc-300">
                  Scan with Omnypark phone app
                </p>
                <p className="mt-1 text-xs text-zinc-500">
                  Preview token #{cycle} · Site ID: {site.id}
                </p>
              </div>
            </div>
          </section>
        </>
      )}

      {viewMode === 'all' && (
        <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
          {SEED_SITES.map((item) => (
            <div
              key={item.id}
              className="rounded-xl border border-zinc-200 bg-white p-5 flex flex-col items-center text-center"
            >
              <img
                src={COMPANY_LOGO_PATH}
                alt="Omnypark Management Services LLC"
                className="logo-crisp h-10 w-auto object-contain block"
              />
              <div className="mt-4 flex items-center gap-2">
                <span
                  className={`h-2 w-2 rounded-full ${item.dotColorClass}`}
                  aria-hidden="true"
                />
                <h2 className="text-base font-bold text-zinc-950">{item.name}</h2>
              </div>
              <p className="mt-1 font-mono text-xs text-zinc-500 tabular-nums">
                Refreshes in {secondsLeft}s
              </p>

              <div className="mt-4 rounded-xl border border-zinc-200 bg-white p-3">
                {qrMap[item.id] ? (
                  <img
                    src={qrMap[item.id]}
                    alt={`Unique QR code for ${item.name}`}
                    className="h-44 w-44 block"
                  />
                ) : (
                  <div className="h-44 w-44 flex items-center justify-center text-xs text-zinc-400">
                    Generating…
                  </div>
                )}
              </div>

              <p className="mt-3 text-xs text-zinc-500">
                Site ID: <span className="font-mono text-zinc-800">{item.id}</span>
              </p>
              <button
                type="button"
                onClick={() => {
                  setSiteId(item.id);
                  setViewMode('single');
                }}
                className="mt-4 min-h-[38px] w-full rounded-lg bg-zinc-900 px-4 py-2 text-xs font-semibold text-white hover:bg-zinc-800 transition-colors cursor-pointer"
              >
                Open full display
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
