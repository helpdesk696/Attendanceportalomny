import { useEffect, useState } from 'react';
import { Download, Share, X } from 'lucide-react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export function PWAInstallButton() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(
    null
  );
  const [isInstalled, setIsInstalled] = useState(false);
  const [isIOS, setIsIOS] = useState(false);
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  useEffect(() => {
    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    setIsInstalled(isStandalone);

    const ua = window.navigator.userAgent.toLowerCase();
    setIsIOS(/iphone|ipad|ipod/.test(ua));

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  if (isInstalled) return null;

  const handleInstall = async () => {
    if (!deferredPrompt) return;
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      setIsInstalled(true);
      setDeferredPrompt(null);
    }
  };

  if (deferredPrompt) {
    return (
      <button
        type="button"
        onClick={() => void handleInstall()}
        className="ui-btn-secondary min-h-[34px] px-2.5 py-1.5"
      >
        <Download className="h-3.5 w-3.5" aria-hidden="true" />
        <span>Install app</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="ui-btn-secondary min-h-[34px] px-2.5 py-1.5"
        >
          <Share className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Install app</span>
        </button>

        {showIOSGuide && (
          <div className="backdrop-enter fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/60 backdrop-blur-sm p-4">
            <div className="modal-enter w-full max-w-sm rounded-2xl border border-zinc-200/90 bg-white overflow-hidden shadow-[0_24px_60px_rgba(9,9,11,0.22)]">
              <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-zinc-200/90">
                <h3 className="text-sm font-bold text-zinc-950">
                  Add Omnypark to iPhone
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="Close install guide"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-zinc-500 hover:bg-zinc-100 hover:text-zinc-950 transition-colors cursor-pointer"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
              <div className="p-5">
                <ol className="space-y-3 text-sm leading-6 text-zinc-700 list-decimal list-inside">
                  <li>
                    Tap the <strong className="text-zinc-950">Share</strong> button in
                    Safari&apos;s bottom bar.
                  </li>
                  <li>
                    Scroll down and tap{' '}
                    <strong className="text-zinc-950">Add to Home Screen</strong>.
                  </li>
                  <li>
                    Tap <strong className="text-zinc-950">Add</strong> in the top-right
                    corner.
                  </li>
                </ol>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  className="ui-btn-dark mt-5 min-h-[42px] w-full"
                >
                  Got it
                </button>
              </div>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
}
