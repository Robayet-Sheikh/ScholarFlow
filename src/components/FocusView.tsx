import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  AlertTriangle,
  Check,
  Copy,
  Gift,
  Headphones,
  HeartHandshake,
  Lock,
  Moon,
  Pause,
  Play,
  RotateCcw,
  Share2,
  ShieldAlert,
  Wind,
  Zap,
} from 'lucide-react';
import { AudioEqualizerBars } from './Illustrations';
import { focusAudioEngine, type AmbientSoundType } from '../lib/audioEngine';
import { AWAY_TEMPLATES, t } from '../lib/i18n';
import type {
  AppLanguage,
  FocusLog,
  FocusMode,
  InterruptionReason,
  UrgeLog,
  UserProfile,
} from '../types';

interface FocusViewProps {
  language: AppLanguage;
  profile: UserProfile;
  focusLogs: FocusLog[];
  urgesResisted: UrgeLog[];
  sleepCutoff: string;
  connectionKeptDates: string[];
  focusedTaskTitle?: string | null;
  onClearFocusedTask?: () => void;
  onUpdateProfile: (patch: Partial<UserProfile>) => Promise<void>;
  onLogFocusSession: (log: Omit<FocusLog, 'id' | 'uid' | 'createdAt'>) => Promise<void>;
  onLogUrgeResisted: (trigger: UrgeLog['trigger']) => Promise<void>;
  onToggleConnectionKeptToday: () => void;
  onUpdateSleepCutoff: (val: string) => void;
  onSetGroupStatus?: (status: 'focusing' | 'break' | 'idle') => Promise<void>;
}

const PRESETS = [
  {
    labelEn: 'Quick Start',
    labelBn: 'কুইক স্টার্ট',
    sub: '5m warm-up',
    minutes: 5,
    mode: 'pomodoro' as FocusMode,
    activeClass: 'bg-gradient-to-br from-emerald-500 to-teal-600 border-emerald-300 text-white shadow-md',
  },
  {
    labelEn: 'Pomodoro',
    labelBn: 'পোমোডোরো',
    sub: '25m sprint',
    minutes: 25,
    mode: 'pomodoro' as FocusMode,
    activeClass: 'bg-gradient-to-br from-blue-500 to-indigo-600 border-sky-300 text-white shadow-md',
  },
  {
    labelEn: 'Deep Block',
    labelBn: 'ডিপ ব্লক',
    sub: '50m study',
    minutes: 50,
    mode: 'deep_work' as FocusMode,
    activeClass: 'bg-gradient-to-br from-violet-500 to-purple-600 border-fuchsia-300 text-white shadow-md',
  },
  {
    labelEn: 'Exam Sprint',
    labelBn: 'এক্সাম স্প্রিন্ট',
    sub: '90m lock',
    minutes: 90,
    mode: 'deep_work' as FocusMode,
    activeClass: 'bg-gradient-to-br from-amber-500 to-rose-600 border-amber-300 text-white shadow-md',
  },
];

const SOUNDSCAPES: Array<{ id: AmbientSoundType; en: string; bn: string; activeClass: string }> = [
  {
    id: 'off',
    en: 'Silent',
    bn: 'নীরব',
    activeClass: 'bg-slate-800 dark:bg-slate-200 text-white dark:text-slate-900 border-transparent',
  },
  {
    id: 'brown_noise',
    en: 'Brown Noise',
    bn: 'ব্রাউন নয়েজ',
    activeClass: 'bg-gradient-to-r from-amber-500 to-orange-500 text-white border-transparent shadow-sm',
  },
  {
    id: 'rain',
    en: 'Soft Rain',
    bn: 'বৃষ্টির শব্দ',
    activeClass: 'bg-gradient-to-r from-sky-500 to-cyan-600 text-white border-transparent shadow-sm',
  },
  {
    id: 'binaural',
    en: '14Hz Beta',
    bn: '১৪ হার্জ ফোকাস',
    activeClass: 'bg-gradient-to-r from-violet-600 to-fuchsia-600 text-white border-transparent shadow-sm',
  },
];

export const FocusView: React.FC<FocusViewProps> = ({
  language,
  profile,
  focusLogs,
  urgesResisted,
  sleepCutoff,
  connectionKeptDates,
  focusedTaskTitle,
  onClearFocusedTask,
  onUpdateProfile,
  onLogFocusSession,
  onLogUrgeResisted,
  onToggleConnectionKeptToday,
  onUpdateSleepCutoff,
  onSetGroupStatus,
}) => {
  const [selectedMinutes, setSelectedMinutes] = useState(25);
  const [customMinutes, setCustomMinutes] = useState(40);
  const [mode, setMode] = useState<FocusMode>('pomodoro');
  const [secondsLeft, setSecondsLeft] = useState(25 * 60);
  const [isRunning, setIsRunning] = useState(false);
  const [monkModeLock, setMonkModeLock] = useState(true);
  const [autoBreak, setAutoBreak] = useState(true);

  const [ambientType, setAmbientType] = useState<AmbientSoundType>('off');
  const [volume, setVolume] = useState(0.25);

  const [tabLeaveCount, setTabLeaveCount] = useState(0);
  const [showAuditModal, setShowAuditModal] = useState(false);
  const [auditReason, setAuditReason] = useState<InterruptionReason>('social_media');
  const [auditNote, setAuditNote] = useState('');
  const [abortPhrase, setAbortPhrase] = useState('');

  // Urge Surfing modal state
  const [showUrgeModal, setShowUrgeModal] = useState(false);
  const [urgeTrigger, setUrgeTrigger] = useState<UrgeLog['trigger']>('reels_shorts');
  const [urgeCountdown, setUrgeCountdown] = useState(15);

  const [windowStart, setWindowStart] = useState(profile.connectionWindowStart || '21:00');
  const [windowEnd, setWindowEnd] = useState(profile.connectionWindowEnd || '22:00');
  const [autoReply, setAutoReply] = useState(profile.autoReplyTemplate || '');
  const [copiedReply, setCopiedReply] = useState(false);
  const [copiedPromise, setCopiedPromise] = useState(false);
  const [savedBoundaries, setSavedBoundaries] = useState(false);
  const [breakSecondsLeft, setBreakSecondsLeft] = useState(0);

  const sessionStartRef = useRef<number | null>(null);
  const todayKey = new Date().toISOString().slice(0, 10);
  const keptConnectionToday = connectionKeptDates.includes(todayKey);

  // Check Sleep Guard
  const now = new Date();
  const currentHHMM = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  const pastSleepCutoff = Boolean(sleepCutoff) && currentHHMM >= sleepCutoff;

  useEffect(() => {
    setWindowStart(profile.connectionWindowStart || '21:00');
    setWindowEnd(profile.connectionWindowEnd || '22:00');
    setAutoReply(profile.autoReplyTemplate || '');
  }, [profile.connectionWindowStart, profile.connectionWindowEnd, profile.autoReplyTemplate]);

  useEffect(() => {
    if (!isRunning) return;
    const id = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(id);
          handleCompleteCleanSession();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [isRunning, selectedMinutes, mode, autoBreak]);

  useEffect(() => {
    if (breakSecondsLeft <= 0) return;
    const id = window.setInterval(() => {
      setBreakSecondsLeft((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, [breakSecondsLeft]);

  useEffect(() => {
    if (!showUrgeModal || urgeCountdown <= 0) return;
    const id = window.setInterval(() => {
      setUrgeCountdown((c) => (c <= 1 ? 0 : c - 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, [showUrgeModal, urgeCountdown]);

  useEffect(() => {
    const handleVisibility = () => {
      if (isRunning && document.hidden) {
        setTabLeaveCount((c) => c + 1);
      } else if (isRunning && !document.hidden && tabLeaveCount > 0) {
        setIsRunning(false);
        focusAudioEngine.stop();
        setShowAuditModal(true);
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, [isRunning, tabLeaveCount]);

  useEffect(() => {
    return () => {
      focusAudioEngine.stop();
    };
  }, []);

  const notifyCompletion = () => {
    if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
      new Notification('ScholarFlow', {
        body: t(
          language,
          'Focus session complete! Guilt-free break minutes unlocked.',
          'ফোকাস সেশন সম্পন্ন! ব্রেক মিনিট যুক্ত হয়েছে।'
        ),
      });
    }
  };

  const handleCompleteCleanSession = async () => {
    setIsRunning(false);
    focusAudioEngine.stop();
    notifyCompletion();
    await onLogFocusSession({
      durationMinutes: selectedMinutes,
      mode,
      completedCleanly: true,
      interruptionReason: 'none',
      note: focusedTaskTitle || (selectedMinutes === 5 ? '5m Quick Start' : ''),
      dateKey: new Date().toISOString().slice(0, 10),
    });
    if (onSetGroupStatus) {
      await onSetGroupStatus('idle');
    }
    setSecondsLeft(selectedMinutes * 60);
    setTabLeaveCount(0);
    if (autoBreak) {
      setBreakSecondsLeft(5 * 60);
    }
  };

  const handleStart = async () => {
    if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'default') {
      Notification.requestPermission().catch(() => {});
    }
    if (secondsLeft === 0) setSecondsLeft(selectedMinutes * 60);
    sessionStartRef.current = Date.now();
    setIsRunning(true);
    if (ambientType !== 'off') {
      focusAudioEngine.start(ambientType, volume);
    }
    if (onSetGroupStatus) {
      await onSetGroupStatus('focusing');
    }
  };

  const handleRequestStop = () => {
    if (!isRunning) return;
    setIsRunning(false);
    focusAudioEngine.stop();
    setShowAuditModal(true);
  };

  const handleSubmitInterruption = async () => {
    if (monkModeLock && abortPhrase.trim().toLowerCase() !== 'i choose focus') {
      return;
    }
    const elapsedMin = Math.max(1, Math.round((selectedMinutes * 60 - secondsLeft) / 60) || 1);
    await onLogFocusSession({
      durationMinutes: elapsedMin,
      mode,
      completedCleanly: false,
      interruptionReason: auditReason,
      note: auditNote,
      dateKey: new Date().toISOString().slice(0, 10),
    });
    if (onSetGroupStatus) {
      await onSetGroupStatus('idle');
    }
    setShowAuditModal(false);
    setAbortPhrase('');
    setAuditNote('');
    setTabLeaveCount(0);
    setSecondsLeft(selectedMinutes * 60);
  };

  const handleResumeAfterWarning = () => {
    setShowAuditModal(false);
    setAbortPhrase('');
    setIsRunning(true);
    if (ambientType !== 'off') {
      focusAudioEngine.start(ambientType, volume);
    }
  };

  const handleAmbientChange = (next: AmbientSoundType) => {
    setAmbientType(next);
    if (isRunning) {
      focusAudioEngine.start(next, volume);
    }
  };

  const handleConfirmUrgeResisted = async () => {
    await onLogUrgeResisted(urgeTrigger);
    setShowUrgeModal(false);
  };

  const handleCopyAutoReply = async () => {
    try {
      await navigator.clipboard.writeText(autoReply);
      setCopiedReply(true);
      setTimeout(() => setCopiedReply(false), 2000);
    } catch {
      // Ignore clipboard error
    }
  };

  const handleSharePromiseCard = async () => {
    const text =
      language === 'bn'
        ? `পড়াশোনার প্রতিশ্রুতি: আমি এখন ${selectedMinutes} মিনিটের ফোকাস সেশনে আছি। আমাদের কথাবার্তার সময়: ${windowStart}–${windowEnd}।`
        : `Study Promise: Locked in for a ${selectedMinutes}m focus block right now. My connection window is ${windowStart}–${windowEnd}!`;
    try {
      if (navigator.share) {
        await navigator.share({ title: 'ScholarFlow', text });
      } else {
        await navigator.clipboard.writeText(text);
      }
      setCopiedPromise(true);
      setTimeout(() => setCopiedPromise(false), 2200);
    } catch {
      try {
        await navigator.clipboard.writeText(text);
        setCopiedPromise(true);
        setTimeout(() => setCopiedPromise(false), 2200);
      } catch {
        // Ignore
      }
    }
  };

  const handleSaveBoundaries = async (e: React.FormEvent) => {
    e.preventDefault();
    await onUpdateProfile({
      connectionWindowStart: windowStart,
      connectionWindowEnd: windowEnd,
      autoReplyTemplate: autoReply,
    });
    setSavedBoundaries(true);
    setTimeout(() => setSavedBoundaries(false), 2000);
  };

  const handleSpendBreak = async (mins: number) => {
    if (profile.earnedLeisureMinutes < mins) return;
    await onUpdateProfile({
      earnedLeisureMinutes: profile.earnedLeisureMinutes - mins,
    });
    setBreakSecondsLeft(mins * 60);
    if (onSetGroupStatus) {
      await onSetGroupStatus('break');
    }
  };

  const mm = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const ss = String(secondsLeft % 60).padStart(2, '0');
  const totalSec = selectedMinutes * 60;
  const progress = totalSec > 0 ? (totalSec - secondsLeft) / totalSec : 0;
  const ringRadius = 104;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference * (1 - progress);

  const todayLogs = focusLogs.filter((l) => l.dateKey === todayKey);
  const todayUrges = urgesResisted.filter((u) => u.dateKey === todayKey).length;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="w-10 h-10 rounded-xl bg-gradient-to-br from-violet-600 to-purple-600 text-white flex items-center justify-center shadow-sm shrink-0">
            <Lock className="w-5 h-5" />
          </span>
          <h1 className="text-2xl font-extrabold text-slate-900 dark:text-slate-50">
            {t(language, 'Focus Shield', 'ফোকাস শিল্ড')}
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => {
              setUrgeCountdown(15);
              setShowUrgeModal(true);
            }}
            className="btn-amber !text-xs min-h-[40px]"
          >
            <Wind className="w-3.5 h-3.5" />
            <span>{t(language, 'Urge Reset (+2m)', 'লোভ সামলেছি (+২মি)')}</span>
          </button>
          <button
            onClick={() => setMonkModeLock((v) => !v)}
            className={monkModeLock ? 'btn-violet !text-xs min-h-[40px]' : 'btn-secondary !text-xs min-h-[40px]'}
          >
            <Lock className="w-3.5 h-3.5" />
            <span>
              {t(language, 'Monk Lock', 'মঙ্ক লক')}: {monkModeLock ? t(language, 'On', 'চালু') : t(language, 'Off', 'বন্ধ')}
            </span>
          </button>
        </div>
      </div>

      {focusedTaskTitle && (
        <div className="surface-card px-4 py-3 flex items-center justify-between gap-3 border-violet-300 dark:border-violet-800 bg-violet-50/70 dark:bg-violet-950/30">
          <p className="text-xs sm:text-sm font-bold text-violet-900 dark:text-violet-200 truncate">
            {t(language, 'Focusing on:', 'চলমান কাজ:')} {focusedTaskTitle}
          </p>
          {onClearFocusedTask && (
            <button
              onClick={onClearFocusedTask}
              className="text-xs font-bold text-slate-500 hover:text-slate-800 dark:hover:text-white cursor-pointer shrink-0"
            >
              {t(language, 'Clear', 'সরান')}
            </button>
          )}
        </div>
      )}

      {pastSleepCutoff && (
        <div className="rounded-2xl border border-indigo-300 dark:border-indigo-800 bg-indigo-50 dark:bg-indigo-950/50 px-4 py-3 flex items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2 text-indigo-800 dark:text-indigo-200 font-semibold">
            <Moon className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
            <span>
              {t(
                language,
                `Sleep Guard active (past ${sleepCutoff}). Wrap up notes and rest your eyes soon!`,
                `স্লিপ গার্ড চালু (${sleepCutoff} অতিক্রম করেছে)। পড়া গুছিয়ে এখন বিশ্রামের প্রস্তুতি নিন!`
              )}
            </span>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Clean Luminous Timer Sanctuary */}
        <section className="lg:col-span-7 surface-card overflow-hidden">
          <div className="relative bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-950 text-white p-6 sm:p-8 space-y-6">
            <div className="relative z-10 space-y-6">
              {/* Preset Switcher + Custom Minutes */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {PRESETS.map((p) => {
                  const active = selectedMinutes === p.minutes;
                  return (
                    <button
                      key={p.minutes}
                      disabled={isRunning}
                      onClick={() => {
                        setSelectedMinutes(p.minutes);
                        setMode(p.mode);
                        setSecondsLeft(p.minutes * 60);
                      }}
                      className={`p-3 rounded-xl border text-left transition-all cursor-pointer disabled:opacity-60 ${
                        active
                          ? p.activeClass
                          : 'bg-white/10 border-white/20 text-slate-100 hover:bg-white/20'
                      }`}
                    >
                      <p className="text-xs font-bold">{t(language, p.labelEn, p.labelBn)}</p>
                      <p className="text-[11px] font-mono opacity-90">{p.sub}</p>
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 text-xs bg-white/10 border border-white/15 rounded-xl px-3.5 py-2">
                <div className="flex items-center gap-2">
                  <Zap className="w-3.5 h-3.5 text-amber-300" />
                  <span className="font-semibold">{t(language, 'Custom mins:', 'কাস্টম মিনিট:')}</span>
                  <input
                    type="number"
                    min={5}
                    max={120}
                    disabled={isRunning}
                    value={customMinutes}
                    onChange={(e) => setCustomMinutes(Math.max(5, Math.min(120, Number(e.target.value) || 5)))}
                    className="w-16 rounded-lg bg-slate-900/80 border border-white/20 px-2 py-1 text-xs font-mono text-white"
                  />
                  <button
                    disabled={isRunning}
                    onClick={() => {
                      setSelectedMinutes(customMinutes);
                      setMode(customMinutes >= 45 ? 'deep_work' : 'pomodoro');
                      setSecondsLeft(customMinutes * 60);
                    }}
                    className="px-2.5 py-1 rounded-lg bg-white/20 hover:bg-white/30 font-bold cursor-pointer disabled:opacity-40"
                  >
                    {t(language, 'Set', 'সেট')}
                  </button>
                </div>

                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={autoBreak}
                    onChange={(e) => setAutoBreak(e.target.checked)}
                    className="accent-emerald-400"
                  />
                  <span className="font-medium">
                    {t(language, 'Auto-start 5m break', 'শেষে ৫মি ব্রেক')}
                  </span>
                </label>
              </div>

              {/* Radial Countdown Ring with Breathing Aura */}
              <div className="py-4 flex flex-col items-center justify-center">
                <div className="relative w-60 h-60 flex items-center justify-center">
                  {isRunning && (
                    <motion.div
                      animate={{ scale: [0.96, 1.06, 0.96], opacity: [0.3, 0.65, 0.3] }}
                      transition={{ duration: 4, repeat: Infinity, ease: 'easeInOut' }}
                      className="absolute inset-2 rounded-full bg-gradient-to-tr from-sky-500/25 via-violet-500/25 to-fuchsia-500/25 blur-xl"
                    />
                  )}
                  <svg className="relative w-full h-full -rotate-90" viewBox="0 0 240 240">
                    <defs>
                      <linearGradient id="focusRingGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                        <stop offset="0%" stopColor="#38BDF8" />
                        <stop offset="50%" stopColor="#818CF8" />
                        <stop offset="100%" stopColor="#E879F9" />
                      </linearGradient>
                    </defs>
                    <circle
                      cx="120"
                      cy="120"
                      r={ringRadius}
                      fill="none"
                      stroke="rgba(255,255,255,0.16)"
                      strokeWidth="12"
                    />
                    <circle
                      cx="120"
                      cy="120"
                      r={ringRadius}
                      fill="none"
                      stroke={isRunning ? 'url(#focusRingGrad)' : '#A5B4FC'}
                      strokeWidth="12"
                      strokeLinecap="round"
                      strokeDasharray={ringCircumference}
                      strokeDashoffset={ringOffset}
                      className="transition-all duration-700"
                    />
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center text-center gap-1">
                    <span className="text-5xl font-extrabold font-mono tabular-nums tracking-tight text-white">
                      {mm}:{ss}
                    </span>
                    <span className="text-xs font-bold text-sky-200">
                      {isRunning
                        ? t(language, 'Shield Active', 'শিল্ড সক্রিয়')
                        : t(language, 'Ready to Focus', 'শুরু করতে প্রস্তুত')}
                    </span>
                    <AudioEqualizerBars active={isRunning && ambientType !== 'off'} />
                  </div>
                </div>
                {tabLeaveCount > 0 && (
                  <p className="text-xs text-amber-300 font-mono font-bold tabular-nums mt-2">
                    {t(language, 'Tab switches detected', 'ট্যাব পরিবর্তন শনাক্ত')}: {tabLeaveCount}
                  </p>
                )}
              </div>

              {/* Tactile Transport Controls */}
              <div className="flex flex-wrap items-center justify-center gap-3">
                {!isRunning ? (
                  <button onClick={handleStart} className="btn-emerald !px-7 !py-3 min-h-[48px]">
                    <Play className="w-4 h-4 fill-current" />
                    <span>{t(language, 'Start Protected Session', 'নিরাপদ সেশন শুরু')}</span>
                  </button>
                ) : (
                  <button onClick={handleRequestStop} className="btn-amber !px-7 !py-3 min-h-[48px]">
                    <Pause className="w-4 h-4" />
                    <span>{t(language, 'Pause / End Early', 'বিরতি / শেষ করুন')}</span>
                  </button>
                )}

                <button
                  disabled={isRunning}
                  onClick={() => setSecondsLeft(selectedMinutes * 60)}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl px-4 py-3 text-xs font-bold bg-white/15 hover:bg-white/25 text-white border border-white/25 disabled:opacity-40 active:scale-[0.98] transition-all cursor-pointer min-h-[48px]"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>{t(language, 'Reset', 'রিসেট')}</span>
                </button>
              </div>
            </div>
          </div>

          {/* Soundscape Selector + Today Audit Strip */}
          <div className="p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs font-bold text-slate-800 dark:text-slate-200">
                <span className="w-7 h-7 rounded-lg bg-violet-100 dark:bg-violet-950/70 text-violet-600 dark:text-violet-400 flex items-center justify-center">
                  <Headphones className="w-4 h-4" />
                </span>
                <span>{t(language, 'Offline Focus Audio', 'অফলাইন ফোকাস অডিও')}</span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {SOUNDSCAPES.map((s) => (
                  <button
                    key={s.id}
                    onClick={() => handleAmbientChange(s.id)}
                    className={`px-3 py-1.5 text-xs font-bold rounded-lg border transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                      ambientType === s.id
                        ? s.activeClass
                        : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-violet-300'
                    }`}
                  >
                    {t(language, s.en, s.bn)}
                  </button>
                ))}
                {ambientType !== 'off' && (
                  <input
                    type="range"
                    min={0.05}
                    max={0.6}
                    step={0.05}
                    value={volume}
                    onChange={(e) => {
                      const v = Number(e.target.value);
                      setVolume(v);
                      focusAudioEngine.setVolume(v);
                    }}
                    className="w-20 accent-violet-600"
                    aria-label="Ambient sound volume"
                  />
                )}
              </div>
            </div>

            <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-2">
              <div className="flex items-center justify-between text-xs font-bold text-slate-600 dark:text-slate-400">
                <span>
                  {t(language, "Today's Focus Audit", 'আজকের ফোকাস অডিট')} ({todayLogs.length})
                </span>
                <span className="text-amber-600 dark:text-amber-400">
                  {todayUrges} {t(language, 'urges resisted', 'লোভ জয়')}
                </span>
              </div>
              {todayLogs.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {t(
                    language,
                    'Complete a session cleanly to earn guilt-free break minutes.',
                    'সফলভাবে সেশন শেষ করলে চিন্তামুক্ত ব্রেক সময় জমা হবে।'
                  )}
                </p>
              ) : (
                <div className="space-y-1.5">
                  {todayLogs.slice(0, 4).map((l) => (
                    <div
                      key={l.id}
                      className={`px-3 py-2 rounded-lg flex items-center justify-between text-xs font-medium ${
                        l.completedCleanly
                          ? 'bg-emerald-50 dark:bg-emerald-950/35 text-emerald-800 dark:text-emerald-300'
                          : 'bg-rose-50 dark:bg-rose-950/35 text-rose-800 dark:text-rose-300'
                      }`}
                    >
                      <span>
                        {l.completedCleanly
                          ? l.note || t(language, 'Clean Focus Session', 'সফল ফোকাস সেশন')
                          : `${t(language, 'Interrupted', 'বিঘ্নিত')} · ${l.interruptionReason.replace('_', ' ')}`}
                      </span>
                      <span className="font-mono font-bold tabular-nums">{l.durationMinutes}m</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </section>

        {/* Right: Earned Leisure + Sleep Guard + Relationship Boundaries */}
        <div className="lg:col-span-5 space-y-6">
          <section className="surface-card p-6 space-y-4 border-t-4 border-t-emerald-500 bg-gradient-to-br from-emerald-50/60 via-white to-teal-50/50 dark:from-emerald-950/25 dark:via-slate-900 dark:to-teal-950/20">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white flex items-center justify-center shadow-sm">
                  <Gift className="w-4 h-4" />
                </span>
                <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                  {t(language, 'Earned Leisure Bank', 'অর্জিত ব্রেক ব্যাংক')}
                </h2>
              </div>
              <span className="text-2xl font-extrabold font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
                {profile.earnedLeisureMinutes}m
              </span>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              {t(
                language,
                'Every 60m of clean study unlocks 15m of guilt-free break. Resisting an urge adds +2m.',
                'প্রতি ৬০ মিনিট সফল পড়াশোনায় ১৫ মিনিট এবং স্ক্রিন-লোভ সামলালে +২ মিনিট ব্রেক জমা হয়।'
              )}
            </p>
            {breakSecondsLeft > 0 ? (
              <div className="p-4 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-600 text-white flex items-center justify-between shadow-md">
                <span className="text-xs font-bold">
                  {t(language, 'Guilt-Free Break Active', 'চিন্তামুক্ত বিরতি চলছে')}
                </span>
                <span className="text-xl font-extrabold font-mono tabular-nums">
                  {String(Math.floor(breakSecondsLeft / 60)).padStart(2, '0')}:
                  {String(breakSecondsLeft % 60).padStart(2, '0')}
                </span>
              </div>
            ) : (
              <div className="flex gap-3">
                <button
                  disabled={profile.earnedLeisureMinutes < 5}
                  onClick={() => handleSpendBreak(5)}
                  className="btn-cyan flex-1 !text-xs"
                >
                  {t(language, 'Take 5m Break', '৫মি বিরতি')}
                </button>
                <button
                  disabled={profile.earnedLeisureMinutes < 15}
                  onClick={() => handleSpendBreak(15)}
                  className="btn-emerald flex-1 !text-xs"
                >
                  {t(language, 'Take 15m Break', '১৫মি বিরতি')}
                </button>
              </div>
            )}

            <div className="pt-3 border-t border-emerald-200/70 dark:border-emerald-900/50 flex items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300 font-semibold">
                <Moon className="w-4 h-4 text-indigo-500" />
                <span>{t(language, 'Sleep Guard Cutoff', 'ঘুমের সময়সীমা')}</span>
              </div>
              <input
                type="time"
                value={sleepCutoff}
                onChange={(e) => onUpdateSleepCutoff(e.target.value)}
                className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1 text-xs font-mono text-slate-900 dark:text-slate-100"
              />
            </div>
          </section>

          <section className="surface-card p-6 space-y-4 border-t-4 border-t-rose-500">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-rose-500 to-pink-600 text-white flex items-center justify-center shadow-sm">
                  <HeartHandshake className="w-4 h-4" />
                </span>
                <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                  {t(language, 'Relationship & Messaging Balance', 'সম্পর্ক ও মেসেজিং ভারসাম্য')}
                </h2>
              </div>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              {t(
                language,
                'Protect study blocks without tension using a daily connection window, polite templates, and a shareable promise card.',
                'পড়ার সময় ভুল বোঝাবুঝি এড়াতে প্রতিদিন একটি নির্দিষ্ট কথার সময় ও ভদ্র অটো-রিপ্লাই ব্যবহার করুন।'
              )}
            </p>

            {/* Quick Bilingual Templates */}
            <div className="flex flex-wrap gap-1.5">
              {AWAY_TEMPLATES.map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => setAutoReply(language === 'bn' ? tpl.bn : tpl.en)}
                  className="px-2.5 py-1 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-[11px] font-bold text-rose-700 dark:text-rose-300 hover:bg-rose-100 cursor-pointer"
                >
                  {language === 'bn' ? tpl.labelBn : tpl.labelEn}
                </button>
              ))}
            </div>

            <form onSubmit={handleSaveBoundaries} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    {t(language, 'Window Start', 'শুরুর সময়')}
                  </label>
                  <input
                    type="time"
                    value={windowStart}
                    onChange={(e) => setWindowStart(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs font-mono text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    {t(language, 'Window End', 'শেষের সময়')}
                  </label>
                  <input
                    type="time"
                    value={windowEnd}
                    onChange={(e) => setWindowEnd(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs font-mono text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  {t(language, 'Study Mode Auto-Reply Template', 'পড়ার সময়ের অটো-রিপ্লাই')}
                </label>
                <textarea
                  rows={2}
                  value={autoReply}
                  onChange={(e) => setAutoReply(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-3 text-xs text-slate-900 dark:text-slate-100"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <button
                  type="button"
                  onClick={handleCopyAutoReply}
                  className={copiedReply ? 'btn-emerald !px-3 !py-2 !text-xs' : 'btn-cyan !px-3 !py-2 !text-xs'}
                >
                  {copiedReply ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedReply ? t(language, 'Copied!', 'কপি হয়েছে!') : t(language, 'Copy Reply', 'কপি')}</span>
                </button>
                <button
                  type="button"
                  onClick={handleSharePromiseCard}
                  className={copiedPromise ? 'btn-emerald !px-3 !py-2 !text-xs' : 'btn-violet !px-3 !py-2 !text-xs'}
                >
                  <Share2 className="w-3.5 h-3.5" />
                  <span>{copiedPromise ? t(language, 'Shared!', 'শেয়ার হয়েছে!') : t(language, 'Promise Card', 'প্রমিস কার্ড')}</span>
                </button>
                <button
                  type="submit"
                  className={savedBoundaries ? 'btn-emerald !px-3.5 !py-2 !text-xs' : 'btn-rose !px-3.5 !py-2 !text-xs'}
                >
                  {savedBoundaries ? t(language, 'Saved!', 'সেভ!') : t(language, 'Save', 'সেভ করুন')}
                </button>
              </div>
            </form>

            <button
              type="button"
              onClick={onToggleConnectionKeptToday}
              className={`w-full py-2.5 px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                keptConnectionToday
                  ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300'
                  : 'bg-slate-50 dark:bg-slate-800/50 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-rose-300'
              }`}
            >
              <Check className="w-3.5 h-3.5" />
              <span>
                {keptConnectionToday
                  ? t(language, 'Honored Connection Window Today ✓', 'আজকের কথার সময় রক্ষা করেছেন ✓')
                  : t(language, 'Check in: Honored Connection Window Today', 'চেক-ইন: আজ কথার সময় রক্ষা করেছি')}
              </span>
            </button>
          </section>
        </div>
      </div>

      {/* 15-Second Urge Surfing Guided Reset Modal */}
      {showUrgeModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-amber-300 dark:border-amber-800 p-6 space-y-4 shadow-2xl text-center">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-amber-500 to-orange-500 text-white mx-auto flex items-center justify-center shadow-md">
              <ShieldAlert className="w-6 h-6" />
            </div>
            <h3 className="text-lg font-extrabold text-slate-900 dark:text-slate-100">
              {t(language, '15-Second Urge Surfing Reset', '১৫ সেকেন্ডের লোভ নিয়ন্ত্রণ রিসেট')}
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              {t(
                language,
                'Take 2 slow breaths. Most scrolling urges fade within 15 seconds when observed.',
                'গভীর শ্বাস নিন। ১৫ সেকেন্ড অপেক্ষা করলেই রিলস বা মেসেজ চেক করার তাড়না কমে যায়।'
              )}
            </p>

            <div className="py-3">
              <motion.div
                animate={{ scale: urgeCountdown > 0 ? [1, 1.14, 1] : 1 }}
                transition={{ duration: 4, repeat: urgeCountdown > 0 ? Infinity : 0 }}
                className="w-24 h-24 rounded-full mx-auto bg-gradient-to-br from-amber-100 to-orange-100 dark:from-amber-950/60 dark:to-orange-950/60 border-4 border-amber-400 flex items-center justify-center"
              >
                <span className="text-3xl font-extrabold font-mono tabular-nums text-amber-700 dark:text-amber-300">
                  {urgeCountdown}s
                </span>
              </motion.div>
            </div>

            <div className="text-left">
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                {t(language, 'Which distraction did you resist?', 'কোন বিভ্রান্তি জয় করলেন?')}
              </label>
              <select
                value={urgeTrigger}
                onChange={(e) => setUrgeTrigger(e.target.value as UrgeLog['trigger'])}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
              >
                <option value="reels_shorts">{t(language, 'Reels / TikTok / Shorts', 'রিলস / টিকটক / শর্টস')}</option>
                <option value="messaging">{t(language, 'Social / Relationship Chat', 'মেসেঞ্জার / হোয়াটসঅ্যাপ চ্যাট')}</option>
                <option value="gaming">{t(language, 'Mobile Gaming', 'মোবাইল গেম')}</option>
                <option value="browsing">{t(language, 'Random News / Browsing', 'অকারণ ব্রাউজিং')}</option>
              </select>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button onClick={() => setShowUrgeModal(false)} className="btn-secondary !px-4 !py-2 !text-xs">
                {t(language, 'Cancel', 'বাতিল')}
              </button>
              <button
                disabled={urgeCountdown > 0}
                onClick={handleConfirmUrgeResisted}
                className="btn-emerald !px-4 !py-2 !text-xs"
              >
                {urgeCountdown > 0
                  ? `${t(language, 'Breathe', 'শ্বাস নিন')} (${urgeCountdown}s)`
                  : t(language, 'Claim +2m Reward', '+২ মিনিট ব্রেক নিন')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Focus Shield Interruption & Friction Audit Modal */}
      {showAuditModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-amber-300 dark:border-amber-800 p-6 space-y-4 shadow-2xl">
            <div className="flex items-center gap-2 text-amber-600 dark:text-amber-400">
              <AlertTriangle className="w-5 h-5" />
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                {t(language, 'Focus Shield Interruption Audit', 'মনোযোগ বিঘ্নিত হওয়ার কারণ')}
              </h3>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              {t(
                language,
                'Logging what pulled you away helps you spot weekly screen-time and messaging leaks.',
                'কেন মনোযোগ নষ্ট হলো তা লিখলে সাপ্তাহিক রিপোর্টে আসল কারণ ধরা পড়বে।'
              )}
            </p>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                {t(language, 'What triggered the interruption?', 'কী কারণে বিভ্রান্ত হলেন?')}
              </label>
              <select
                value={auditReason}
                onChange={(e) => setAuditReason(e.target.value as InterruptionReason)}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
              >
                <option value="social_media">{t(language, 'Social Media / Short Videos', 'সোশ্যাল মিডিয়া / শর্ট ভিডিও')}</option>
                <option value="relationship_chat">{t(language, 'Messaging / Relationship Distraction', 'মেসেজিং / সম্পর্কের চ্যাট')}</option>
                <option value="fatigue">{t(language, 'Mental Fatigue / Need Water', 'ক্লান্তি / পানি বিরতি')}</option>
                <option value="other">{t(language, 'Urgent Academic / Personal Task', 'জরুরি পড়াশোনা বা ব্যক্তিগত কাজ')}</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                {t(language, 'Optional Note', 'সংক্ষিপ্ত নোট')}
              </label>
              <input
                type="text"
                value={auditNote}
                onChange={(e) => setAuditNote(e.target.value)}
                placeholder="e.g., Checked reels during problem 3"
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
              />
            </div>

            {monkModeLock && (
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  {t(language, 'Type', 'লিখুন')}{' '}
                  <span className="font-mono font-bold text-violet-600">I choose focus</span>{' '}
                  {t(language, 'to confirm ending early', 'সেশন শেষ করতে নিশ্চিত করুন')}
                </label>
                <input
                  type="text"
                  value={abortPhrase}
                  onChange={(e) => setAbortPhrase(e.target.value)}
                  placeholder="I choose focus"
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
                />
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button onClick={handleResumeAfterWarning} className="btn-emerald !px-4 !py-2 !text-xs">
                {t(language, 'Resume Study', 'পড়ায় ফিরুন')}
              </button>
              <button
                onClick={handleSubmitInterruption}
                disabled={monkModeLock && abortPhrase.trim().toLowerCase() !== 'i choose focus'}
                className="btn-rose !px-4 !py-2 !text-xs"
              >
                {t(language, 'Log & End Session', 'লগ করে শেষ করুন')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
