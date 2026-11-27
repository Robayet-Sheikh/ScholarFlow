import React, { useState } from 'react';
import { Download, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { t } from '../lib/i18n';
import type { AppLanguage } from '../types';

export const PWAInstallButton: React.FC<{ language?: AppLanguage }> = ({ language = 'en' }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button onClick={install} className="btn-cyan !px-3.5 !py-2 !text-xs min-h-[38px]">
        <Download className="w-3.5 h-3.5" />
        <span>{t(language, 'Install App', 'অ্যাপ ইনস্টল')}</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          onClick={() => setShowIOSGuide(true)}
          className="btn-cyan !px-3.5 !py-2 !text-xs min-h-[38px]"
        >
          <Smartphone className="w-3.5 h-3.5" />
          <span>{t(language, 'Install iOS', 'আইওএস ইনস্টল')}</span>
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4">
            <div className="w-full max-w-sm rounded-2xl bg-white dark:bg-slate-900 border border-sky-200 dark:border-sky-900 p-6 space-y-4 shadow-2xl">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  {t(language, 'Install on iPhone or iPad', 'আইফোন বা আইপ্যাডে ইনস্টল করুন')}
                </h3>
                <button
                  onClick={() => setShowIOSGuide(false)}
                  className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  aria-label="Close"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                {t(
                  language,
                  '1. Tap Share in your Safari toolbar. 2. Select Add to Home Screen for offline access.',
                  '১. সাফারি টুলবারে শেয়ার আইকনে ট্যাপ করুন। ২. অফলাইন ব্যবহারের জন্য Add to Home Screen নির্বাচন করুন।'
                )}
              </p>
              <button onClick={() => setShowIOSGuide(false)} className="btn-primary w-full">
                {t(language, 'Got it', 'বুঝেছি')}
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};

export const OfflineIndicator: React.FC<{ language?: AppLanguage }> = ({ language = 'en' }) => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-20 lg:bottom-5 left-4 z-50 flex items-center gap-2 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 px-3.5 py-2 text-xs font-bold text-white shadow-lg border border-amber-400"
    >
      <span>
        {t(
          language,
          'Offline Mode — Changes are saved locally and will sync automatically.',
          'অফলাইন মোড — সব পরিবর্তন লোকালি সেভ আছে, ইন্টারনেট এলে সিঙ্ক হবে।'
        )}
      </span>
    </div>
  );
};
