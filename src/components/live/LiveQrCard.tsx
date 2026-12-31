import { useCallback, useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { AlertCircle, Loader2, RefreshCw } from 'lucide-react';
import { supabase } from '../../lib/supabase';

interface QrTokenResponse {
  token: string;
  siteId: string;
  siteName: string;
  issuedAt: string;
  expiresAt: string;
  serverTime: string;
  refreshSeconds: number;
  validitySeconds: number;
  error?: string;
}

interface LiveQrCardProps {
  siteId: string;
  siteName?: string;
  compact?: boolean;
}

export function LiveQrCard({ siteId, siteName, compact = false }: LiveQrCardProps) {
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [resolvedSiteName, setResolvedSiteName] = useState<string>(siteName ?? 'Site');
  const [refreshSeconds, setRefreshSeconds] = useState(30);
  const [secondsLeft, setSecondsLeft] = useState(30);
  const [expiresAtMs, setExpiresAtMs] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const nextRefreshAtRef = useRef<number | null>(null);
  const fetchingRef = useRef(false);

  const fetchToken = useCallback(async () => {
    if (!supabase || !siteId || fetchingRef.current) return;
    fetchingRef.current = true;
    try {
      const { data, error: fnErr } = await supabase.functions.invoke<QrTokenResponse>(
        'issue-qr-token',
        {
          body: { siteId },
        }
      );

      if (fnErr) {
        let msg = fnErr.message || 'Unable to load QR token.';
        const ctx = (fnErr as { context?: Response }).context;
        if (ctx && typeof ctx.json === 'function') {
          try {
            const parsed = (await ctx.json()) as { error?: string };
            if (parsed?.error) msg = parsed.error;
          } catch {
            // Keep default message
          }
        }
        if (msg.toLowerCase().includes('failed to send a request')) {
          msg =
            'Could not reach "issue-qr-token" in Supabase. Deploy it with "Verify JWT with legacy secret" turned OFF and add QR_HMAC_SECRET.';
        }
        throw new Error(msg);
      }

      if (!data?.token || data.error) {
        throw new Error(data?.error ?? 'No QR token returned by server.');
      }

      const dataUrl = await QRCode.toDataURL(data.token, {
        width: compact ? 320 : 520,
        margin: 2,
        errorCorrectionLevel: 'M',
        color: {
          dark: '#111111',
          light: '#FFFFFF',
        },
      });

      const refresh = Math.max(10, data.refreshSeconds || 30);
      const clientNow = Date.now();
      const serverNow = Date.parse(data.serverTime);
      const offsetMs = Number.isFinite(serverNow) ? serverNow - clientNow : 0;
      const serverExp = Date.parse(data.expiresAt);

      setQrDataUrl(dataUrl);
      setResolvedSiteName(data.siteName || siteName || 'Site');
      setRefreshSeconds(refresh);
      setSecondsLeft(refresh);
      setExpiresAtMs(Number.isFinite(serverExp) ? serverExp - offsetMs : clientNow + 45000);
      nextRefreshAtRef.current = clientNow + refresh * 1000;
      setError(null);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to refresh QR code.';
      setError(msg);
      // Retry quickly in 6 seconds on transient network drop
      nextRefreshAtRef.current = Date.now() + 6000;
    } finally {
      setLoading(false);
      fetchingRef.current = false;
    }
  }, [compact, siteId, siteName]);

  useEffect(() => {
    setLoading(true);
    setQrDataUrl(null);
    setError(null);
    void fetchToken();
  }, [fetchToken]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      const now = Date.now();
      if (expiresAtMs && now >= expiresAtMs) {
        // Never show an expired QR code on screen
        setQrDataUrl(null);
      }
      if (nextRefreshAtRef.current) {
        const remaining = Math.max(
          0,
          Math.ceil((nextRefreshAtRef.current - now) / 1000)
        );
        setSecondsLeft(remaining);
        if (now >= nextRefreshAtRef.current && !fetchingRef.current) {
          void fetchToken();
        }
      }
    }, 500);

    return () => window.clearInterval(timer);
  }, [expiresAtMs, fetchToken]);

  const progressPct = Math.min(100, Math.max(0, (secondsLeft / refreshSeconds) * 100));

  if (compact) {
    return (
      <div className="rounded-2xl border border-zinc-200 bg-white p-5 flex flex-col items-center text-center">
        <p className="text-sm font-bold text-zinc-950">{siteName ?? resolvedSiteName}</p>
        <div className="mt-4 w-full max-w-[240px] aspect-square rounded-xl border border-zinc-100 bg-white flex items-center justify-center p-2">
          {loading && !qrDataUrl ? (
            <Loader2 className="h-7 w-7 animate-spin text-zinc-400" aria-hidden="true" />
          ) : qrDataUrl ? (
            <img
              src={qrDataUrl}
              alt={`Live attendance QR code for ${resolvedSiteName}`}
              className="w-full h-full object-contain block"
            />
          ) : (
            <div className="px-3 text-center space-y-2">
              <AlertCircle className="h-6 w-6 text-red-500 mx-auto" aria-hidden="true" />
              <p className="text-[11px] leading-4 text-zinc-600">
                {error ?? 'Waiting for fresh QR token…'}
              </p>
              <button
                type="button"
                onClick={() => void fetchToken()}
                className="inline-flex items-center gap-1 rounded-md border border-zinc-200 px-2.5 py-1 text-[11px] font-semibold text-zinc-800 hover:bg-zinc-50 cursor-pointer"
              >
                <RefreshCw className="h-3 w-3" aria-hidden="true" />
                <span>Retry</span>
              </button>
            </div>
          )}
        </div>

        <div className="mt-4 w-full max-w-[240px]">
          <div className="h-1.5 w-full rounded-full bg-zinc-100 overflow-hidden">
            <div
              className="h-full rounded-full bg-emerald-600 transition-all duration-500"
              style={{ width: `${progressPct}%` }}
            />
          </div>
          <p className="mt-2 font-mono text-xs text-zinc-500 tabular-nums">
            {error ? 'Retrying…' : `Refreshes in ${secondsLeft}s`}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full max-w-[440px] rounded-3xl bg-white p-7 sm:p-9 text-zinc-900 shadow-2xl">
      <div className="aspect-square w-full rounded-2xl border border-zinc-100 bg-white flex items-center justify-center p-2">
        {loading && !qrDataUrl ? (
          <div className="flex flex-col items-center gap-3 text-zinc-500">
            <Loader2 className="h-10 w-10 animate-spin" aria-hidden="true" />
            <span className="text-sm font-medium">Loading live QR…</span>
          </div>
        ) : qrDataUrl ? (
          <img
            src={qrDataUrl}
            alt={`Live attendance QR code for ${resolvedSiteName}`}
            className="w-full h-full object-contain block"
          />
        ) : (
          <div className="flex flex-col items-center justify-center gap-3 p-6 text-center">
            <AlertCircle className="h-10 w-10 text-red-500" aria-hidden="true" />
            <p className="text-sm font-bold text-zinc-900">QR paused — reconnecting</p>
            <p className="text-xs leading-5 text-zinc-600 max-w-xs">
              {error ?? 'Expired token hidden for security. Fetching a fresh code.'}
            </p>
            <button
              type="button"
              onClick={() => void fetchToken()}
              className="mt-1 inline-flex items-center gap-1.5 rounded-lg bg-zinc-900 px-4 py-2 text-xs font-semibold text-white hover:bg-zinc-800 cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Retry now</span>
            </button>
          </div>
        )}
      </div>

      <div className="mt-6">
        <div className="h-2 w-full rounded-full bg-zinc-100 overflow-hidden">
          <div
            className="h-full rounded-full bg-emerald-600 transition-all duration-500"
            style={{ width: `${progressPct}%` }}
          />
        </div>
        <div className="mt-3 flex items-center justify-between text-xs">
          <span className="font-medium text-zinc-500">
            {error ? 'Waiting for server…' : 'Scan with Omnypark phone app'}
          </span>
          <span className="font-mono font-bold text-zinc-950 tabular-nums">
            {error ? 'Retry' : `${secondsLeft}s`}
          </span>
        </div>
      </div>
    </div>
  );
}
