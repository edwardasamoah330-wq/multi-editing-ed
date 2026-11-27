import React, { useState } from 'react';
import { Download, Monitor, Smartphone, X, ExternalLink } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  const { isInstallable, isInstalled, isIOS, isAndroid, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  const handleInstallClick = async () => {
    if (isInstallable) {
      const outcome = await install();
      if (outcome !== 'unavailable') return;
    }
    setShowGuide(true);
  };

  const isInIframe = typeof window !== 'undefined' && window.self !== window.top;

  return (
    <>
      <button
        type="button"
        onClick={handleInstallClick}
        className={`inline-flex items-center justify-center gap-2 rounded-lg bg-amber-500 text-slate-950 font-semibold hover:bg-amber-400 active:scale-[0.98] transition-all whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400 ${
          compact ? 'min-h-[40px] px-3 py-1.5 text-xs' : 'min-h-[40px] px-4 py-2 text-xs sm:text-sm'
        }`}
      >
        <Download className="w-4 h-4 shrink-0" />
        <span>Install App</span>
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="install-modal-title"
        >
          <div className="w-full max-w-md rounded-2xl bg-[#131720] border border-white/10 p-6 shadow-2xl text-slate-100">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 id="install-modal-title" className="text-lg font-bold tracking-tight text-white">
                  Install ED Multi Editor
                </h2>
                <p className="mt-1 text-sm text-slate-400">
                  Run ED Multi Editor as a standalone app with offline studio support on PC and Android.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-400 hover:text-white hover:bg-white/5 transition-colors cursor-pointer"
                aria-label="Close install instructions"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="mt-5 space-y-4">
              {isInIframe && (
                <div className="rounded-xl bg-amber-500/10 border border-amber-500/25 p-3.5">
                  <p className="text-xs text-amber-200 leading-relaxed">
                    Browser install prompts require opening the app directly outside an embedded preview frame.
                  </p>
                  <a
                    href={typeof window !== 'undefined' ? window.location.href : '/'}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-2.5 inline-flex items-center gap-1.5 text-xs font-semibold text-amber-400 hover:text-amber-300"
                  >
                    <span>Open Standalone Tab to Install</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              )}

              {!isIOS && (
                <>
                  <div className={`rounded-xl border p-4 ${!isAndroid ? 'border-amber-500/35 bg-[#191E29]' : 'border-white/8 bg-[#161B26]'}`}>
                    <div className="flex items-center gap-2.5 text-sm font-semibold text-white">
                      <Monitor className="w-4 h-4 text-amber-400 shrink-0" />
                      <span>PC (Chrome / Edge / Brave)</span>
                    </div>
                    <p className="mt-1.5 text-xs text-slate-300 leading-relaxed">
                      Click the install icon in the right side of your address bar, or open browser menu → <strong>Cast, save, and share</strong> → <strong>Install ED Multi Editor</strong>.
                    </p>
                  </div>

                  <div className={`rounded-xl border p-4 ${isAndroid ? 'border-amber-500/35 bg-[#191E29]' : 'border-white/8 bg-[#161B26]'}`}>
                    <div className="flex items-center gap-2.5 text-sm font-semibold text-white">
                      <Smartphone className="w-4 h-4 text-amber-400 shrink-0" />
                      <span>Android (Chrome / Edge)</span>
                    </div>
                    <p className="mt-1.5 text-xs text-slate-300 leading-relaxed">
                      Tap the <strong>⋮</strong> menu in Chrome, then tap <strong>Add to Home screen</strong> → <strong>Install</strong> to add ED Multi Editor to your app drawer.
                    </p>
                  </div>
                </>
              )}

              {isIOS && (
                <div className="rounded-xl border border-amber-500/35 bg-[#191E29] p-4">
                  <div className="flex items-center gap-2.5 text-sm font-semibold text-white">
                    <Smartphone className="w-4 h-4 text-amber-400 shrink-0" />
                    <span>iPhone & iPad (Safari)</span>
                  </div>
                  <p className="mt-1.5 text-xs text-slate-300 leading-relaxed">
                    1. Tap the <strong>Share</strong> icon in Safari.<br />
                    2. Scroll down and tap <strong>Add to Home Screen</strong>.
                  </p>
                </div>
              )}
            </div>

            <div className="mt-5 flex justify-end">
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="min-h-[44px] px-5 py-2 rounded-lg bg-white/8 hover:bg-white/12 text-sm font-medium text-white transition-colors cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
