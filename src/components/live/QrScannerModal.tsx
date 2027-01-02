import { useEffect, useRef, useState } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import { AlertCircle, Camera, Loader2, MapPin, X } from 'lucide-react';
import { supabase } from '../../lib/supabase';

export interface PunchSuccessResult {
  action: 'punch_in' | 'punch_out' | 'ignored_duplicate';
  siteName?: string;
  message: string;
}

interface QrScannerModalProps {
  onClose: () => void;
  onSuccess: (result: PunchSuccessResult) => void;
}

type StepState = 'starting_camera' | 'scanning' | 'getting_gps' | 'submitting' | 'error';

const READER_ELEMENT_ID = 'omnypark-qr-reader';

function getCurrentPosition(): Promise<GeolocationPosition> {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error('GPS location is not supported on this device.'));
      return;
    }
    navigator.geolocation.getCurrentPosition(resolve, reject, {
      enableHighAccuracy: true,
      timeout: 15000,
      maximumAge: 0,
    });
  });
}

export function QrScannerModal({ onClose, onSuccess }: QrScannerModalProps) {
  const [step, setStep] = useState<StepState>('starting_camera');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const handledScanRef = useRef(false);

  const stopCameraSafely = async () => {
    const instance = scannerRef.current;
    scannerRef.current = null;
    if (!instance) return;
    try {
      if (instance.isScanning) {
        await instance.stop();
      }
      instance.clear();
    } catch {
      // Ignore cleanup errors when modal unmounts
    }
  };

  const handleDecodedToken = async (decodedText: string) => {
    if (handledScanRef.current) return;
    handledScanRef.current = true;

    await stopCameraSafely();
    setStep('getting_gps');
    setErrorMsg(null);

    let position: GeolocationPosition;
    try {
      position = await getCurrentPosition();
    } catch (geoErr) {
      const code = (geoErr as GeolocationPositionError)?.code;
      const msg =
        code === 1
          ? 'Location permission denied. Allow GPS access in your browser settings and try again.'
          : code === 2
            ? 'Could not determine your GPS position. Turn on location services and move near an entrance.'
            : code === 3
              ? 'GPS check timed out. Step into an open area and try again.'
              : 'Unable to read GPS location.';
      setErrorMsg(msg);
      setStep('error');
      return;
    }

    if (!supabase) {
      setErrorMsg('Supabase connection is not configured.');
      setStep('error');
      return;
    }

    setStep('submitting');
    try {
      const { data, error } = await supabase.functions.invoke<{
        ok?: boolean;
        action?: 'punch_in' | 'punch_out' | 'ignored_duplicate';
        siteName?: string;
        message?: string;
        error?: string;
      }>('punch', {
        body: {
          token: decodedText.trim(),
          lat: position.coords.latitude,
          lng: position.coords.longitude,
          accuracy: position.coords.accuracy,
        },
      });

      if (error) {
        let msg = error.message || 'Punch request failed.';
        const ctx = (error as { context?: Response }).context;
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
            'Could not reach the "punch" Edge Function in Supabase. Deploy it with "Verify JWT with legacy secret" turned OFF.';
        }
        throw new Error(msg);
      }

      if (!data?.ok || !data.action) {
        throw new Error(data?.error ?? 'Could not record attendance.');
      }

      onSuccess({
        action: data.action,
        siteName: data.siteName,
        message: data.message ?? 'Attendance recorded.',
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to record punch.');
      setStep('error');
    }
  };

  useEffect(() => {
    let cancelled = false;

    const start = async () => {
      try {
        const scanner = new Html5Qrcode(READER_ELEMENT_ID);
        scannerRef.current = scanner;

        await scanner.start(
          { facingMode: 'environment' },
          {
            fps: 10,
            qrbox: { width: 240, height: 240 },
            aspectRatio: 1,
          },
          (decodedText) => {
            if (!cancelled) {
              void handleDecodedToken(decodedText);
            }
          },
          () => {
            // Frame scan misses are expected while aiming camera
          }
        );

        if (!cancelled) {
          setStep('scanning');
        }
      } catch {
        if (!cancelled) {
          setErrorMsg(
            'Camera permission was denied or no camera is available. Allow camera access and try again.'
          );
          setStep('error');
        }
      }
    };

    void start();

    return () => {
      cancelled = true;
      void stopCameraSafely();
    };
  }, []);

  const handleClose = async () => {
    await stopCameraSafely();
    onClose();
  };

  return (
    <div className="backdrop-enter fixed inset-0 z-50 bg-zinc-950/80 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="modal-enter w-full max-w-sm rounded-2xl border border-zinc-200/90 bg-white overflow-hidden shadow-[0_24px_60px_rgba(9,9,11,0.28)]">
        <div className="flex items-center justify-between px-5 py-4 border-b border-zinc-200/90">
          <div className="flex items-center gap-2">
            <Camera className="h-4 w-4 text-emerald-700" aria-hidden="true" />
            <h2 className="text-sm font-bold text-zinc-950">Scan branch QR</h2>
          </div>
          <button
            type="button"
            onClick={() => void handleClose()}
            aria-label="Close scanner"
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-zinc-500 hover:bg-zinc-100 hover:text-zinc-950 transition-colors cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="p-5">
          {(step === 'starting_camera' || step === 'scanning') && (
            <div className="space-y-4">
              <div className="relative overflow-hidden rounded-xl border border-zinc-800/80 bg-[#0f0f10] aspect-square">
                <div id={READER_ELEMENT_ID} className="w-full h-full" />
                {step === 'scanning' && (
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-8"
                  >
                    <span className="absolute top-0 left-0 h-5 w-5 border-t-2 border-l-2 border-emerald-400/90" />
                    <span className="absolute top-0 right-0 h-5 w-5 border-t-2 border-r-2 border-emerald-400/90" />
                    <span className="absolute bottom-0 left-0 h-5 w-5 border-b-2 border-l-2 border-emerald-400/90" />
                    <span className="absolute bottom-0 right-0 h-5 w-5 border-b-2 border-r-2 border-emerald-400/90" />
                  </div>
                )}
                {step === 'starting_camera' && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-2.5 bg-[#0f0f10] text-white text-xs">
                    <Loader2 className="h-6 w-6 animate-spin text-emerald-400" />
                    <span className="text-zinc-300">Starting camera…</span>
                  </div>
                )}
              </div>
              <p className="text-center text-xs text-zinc-500 leading-5">
                Point your camera at the live QR code on your site display. GPS is checked
                automatically after scanning.
              </p>
            </div>
          )}

          {(step === 'getting_gps' || step === 'submitting') && (
            <div className="py-12 flex flex-col items-center justify-center gap-3 text-center">
              {step === 'getting_gps' ? (
                <>
                  <div className="relative flex h-12 w-12 items-center justify-center">
                    <Loader2 className="h-12 w-12 animate-spin text-emerald-700/30" />
                    <MapPin
                      className="absolute h-5 w-5 text-emerald-700"
                      aria-hidden="true"
                    />
                  </div>
                  <p className="text-sm font-bold text-zinc-950">Checking your location…</p>
                  <p className="text-xs text-zinc-500 max-w-xs">
                    Verifying you are inside the site GPS radius.
                  </p>
                </>
              ) : (
                <>
                  <Loader2 className="h-8 w-8 animate-spin text-emerald-700" />
                  <p className="text-sm font-bold text-zinc-950">Recording attendance…</p>
                  <p className="text-xs text-zinc-500 max-w-xs">
                    Verifying QR signature and shift schedule.
                  </p>
                </>
              )}
            </div>
          )}

          {step === 'error' && (
            <div className="py-6 flex flex-col items-center text-center gap-3">
              <AlertCircle className="h-10 w-10 text-red-600" aria-hidden="true" />
              <p className="text-sm font-bold text-zinc-950">Punch not recorded</p>
              <p className="text-xs leading-5 text-zinc-600 max-w-xs">{errorMsg}</p>
              <div className="mt-3 flex items-center gap-2 w-full">
                <button
                  type="button"
                  onClick={() => void handleClose()}
                  className="ui-btn-secondary flex-1 min-h-[44px]"
                >
                  Close
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
