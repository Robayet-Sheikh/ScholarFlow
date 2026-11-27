import React, { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  Activity,
  BarChart2,
  Check,
  CheckCircle2,
  Circle,
  Copy,
  FileText,
  Flame,
  HeartHandshake,
  Loader2,
  Plus,
  Printer,
  ShieldCheck,
  Sparkles,
  Target,
  Trash2,
  X,
} from 'lucide-react';
import { t } from '../lib/i18n';
import { generateWeeklyInsightsSmart } from '../lib/smartEngine';
import type {
  AcademicTask,
  AIWeeklyInsight,
  AppLanguage,
  FocusLog,
  Habit,
  HabitCategory,
  UrgeLog,
} from '../types';

interface AnalyticsViewProps {
  language: AppLanguage;
  tasks: AcademicTask[];
  habits: Habit[];
  focusLogs: FocusLog[];
  urgesResisted: UrgeLog[];
  connectionKeptDates: string[];
  onAddHabit: (
    input: Omit<Habit, 'id' | 'uid' | 'completedDates' | 'createdAt' | 'updatedAt'>
  ) => Promise<void>;
  onToggleHabitDate: (habitId: string, dateKey: string) => Promise<void>;
  onDeleteHabit: (habitId: string) => Promise<void>;
}

const PERIOD_STYLES: Record<'daily' | 'weekly' | 'monthly', string> = {
  daily: 'from-sky-500 to-cyan-600',
  weekly: 'from-violet-600 to-purple-600',
  monthly: 'from-amber-500 to-orange-500',
};

const CATEGORY_CHIP: Record<HabitCategory, string> = {
  study: 'bg-sky-100 text-sky-700 dark:bg-sky-950/80 dark:text-sky-300',
  digital_detox: 'bg-violet-100 text-violet-700 dark:bg-violet-950/80 dark:text-violet-300',
  sleep: 'bg-indigo-100 text-indigo-700 dark:bg-indigo-950/80 dark:text-indigo-300',
  health: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/80 dark:text-emerald-300',
};

function computeHabitStreak(completedDates: string[], todayKey: string): number {
  if (completedDates.length === 0) return 0;
  const set = new Set(completedDates);
  const todayMs = new Date(todayKey).getTime();
  let startOffset = set.has(todayKey) ? 0 : 1;
  let streak = 0;
  for (let i = startOffset; i < 365; i++) {
    const d = new Date(todayMs - i * 86400000).toISOString().slice(0, 10);
    if (set.has(d)) {
      streak++;
    } else {
      break;
    }
  }
  return streak;
}

export const AnalyticsView: React.FC<AnalyticsViewProps> = ({
  language,
  tasks,
  habits,
  focusLogs,
  urgesResisted,
  connectionKeptDates,
  onAddHabit,
  onToggleHabitDate,
  onDeleteHabit,
}) => {
  const [period, setPeriod] = useState<'daily' | 'weekly' | 'monthly'>('weekly');
  const [habitTitle, setHabitTitle] = useState('');
  const [habitCategory, setHabitCategory] = useState<HabitCategory>('study');
  const [habitTarget, setHabitTarget] = useState(5);

  const [insights, setInsights] = useState<AIWeeklyInsight[]>([]);
  const [insightLoading, setInsightLoading] = useState(false);
  const [insightError, setInsightError] = useState('');
  const [bannerFailed, setBannerFailed] = useState(false);

  const [showReportModal, setShowReportModal] = useState(false);
  const [copiedReport, setCopiedReport] = useState(false);

  const today = new Date();
  const todayKey = today.toISOString().slice(0, 10);

  const periodDays = period === 'daily' ? 1 : period === 'weekly' ? 7 : 30;
  const cutoffDate = new Date(today.getTime() - (periodDays - 1) * 86400000)
    .toISOString()
    .slice(0, 10);

  const periodLogs = useMemo(
    () => focusLogs.filter((l) => l.dateKey >= cutoffDate),
    [focusLogs, cutoffDate]
  );

  const cleanMinutes = periodLogs
    .filter((l) => l.completedCleanly)
    .reduce((acc, l) => acc + l.durationMinutes, 0);

  const interruptedLogs = periodLogs.filter((l) => !l.completedCleanly);
  const distractionBreakdown = useMemo(() => {
    const counts: Record<string, number> = {
      social_media: 0,
      relationship_chat: 0,
      fatigue: 0,
      other: 0,
    };
    interruptedLogs.forEach((l) => {
      if (l.interruptionReason in counts) {
        counts[l.interruptionReason] += l.durationMinutes;
      }
    });
    return counts;
  }, [interruptedLogs]);

  const completedTasksCount = tasks.filter((tItem) => tItem.status === 'completed').length;
  const taskCompletionRate =
    tasks.length > 0 ? Math.round((completedTasksCount / tasks.length) * 100) : 0;

  const periodUrgesCount = useMemo(
    () => urgesResisted.filter((u) => u.dateKey >= cutoffDate).length,
    [urgesResisted, cutoffDate]
  );
  const periodConnectionDays = useMemo(
    () => connectionKeptDates.filter((d) => d >= cutoffDate).length,
    [connectionKeptDates, cutoffDate]
  );

  // Last 7 days focus chart data
  const last7DaysChart = useMemo(() => {
    const list: Array<{ key: string; label: string; minutes: number }> = [];
    for (let i = 6; i >= 0; i--) {
      const dateObj = new Date(today.getTime() - i * 86400000);
      const key = dateObj.toISOString().slice(0, 10);
      const label = dateObj.toLocaleDateString(language === 'bn' ? 'bn-BD' : undefined, {
        weekday: 'short',
      });
      const minutes = focusLogs
        .filter((l) => l.dateKey === key && l.completedCleanly)
        .reduce((sum, l) => sum + l.durationMinutes, 0);
      list.push({ key, label, minutes });
    }
    return list;
  }, [focusLogs, todayKey, language]);

  const maxChartMin = Math.max(120, ...last7DaysChart.map((d) => d.minutes));

  const heatmapDays = useMemo(() => {
    const days: Array<{ key: string; count: number }> = [];
    const totalHabits = Math.max(1, habits.length);
    for (let i = 83; i >= 0; i--) {
      const d = new Date(today.getTime() - i * 86400000).toISOString().slice(0, 10);
      const count = habits.filter((h) => h.completedDates.includes(d)).length;
      const ratio = habits.length === 0 ? 0 : count / totalHabits;
      days.push({ key: d, count: Math.round(ratio * 4) });
    }
    return days;
  }, [habits, todayKey]);

  const handleCreateHabit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!habitTitle.trim()) return;
    await onAddHabit({
      title: habitTitle.trim(),
      category: habitCategory,
      targetPerWeek: habitTarget,
    });
    setHabitTitle('');
  };

  const handleGenerateInsights = async () => {
    setInsightError('');
    setInsightLoading(true);
    const topReasonEntry = Object.entries(distractionBreakdown).sort((a, b) => b[1] - a[1])[0];
    const summaryPayload = {
      focusMinutes: cleanMinutes,
      cleanSessions: periodLogs.filter((l) => l.completedCleanly).length,
      interruptedSessions: interruptedLogs.length,
      topDistraction: topReasonEntry?.[1] ? topReasonEntry[0] : 'none',
      habitCompletionRate: taskCompletionRate,
      lateNightMinutes: 0,
      urgesResisted: periodUrgesCount,
    };

    try {
      let nextInsights: AIWeeklyInsight[] = [];
      try {
        const res = await fetch('/api/ai/weekly-insight', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ...summaryPayload, language }),
        });
        const data = await res.json();
        if (res.ok && Array.isArray(data.insights) && data.insights.length > 0) {
          nextInsights = data.insights;
        } else {
          nextInsights = generateWeeklyInsightsSmart(summaryPayload, language);
        }
      } catch {
        nextInsights = generateWeeklyInsightsSmart(summaryPayload, language);
      }
      setInsights(nextInsights);
    } catch (err) {
      setInsightError(err instanceof Error ? err.message : 'Unable to fetch coaching insights.');
    } finally {
      setInsightLoading(false);
    }
  };

  const reportSummaryText = useMemo(() => {
    if (language === 'bn') {
      return `ScholarFlow সাপ্তাহিক রিপোর্ট কার্ড (${todayKey})
- মনোযোগী পড়াশোনা: ${cleanMinutes} মিনিট (${periodLogs.filter((l) => l.completedCleanly).length} সেশন)
- টাস্ক সম্পন্ন: ${completedTasksCount}/${tasks.length} (${taskCompletionRate}%)
- লোভ জয় (Urges Resisted): ${periodUrgesCount} বার
- কানেকশন উইন্ডো রক্ষা: ${periodConnectionDays} দিন
- বিঘ্নিত সেশন: ${interruptedLogs.length} বার`;
    }
    return `ScholarFlow Weekly Report Card (${todayKey})
- Clean Focus Time: ${cleanMinutes} mins (${periodLogs.filter((l) => l.completedCleanly).length} clean sessions)
- Task Completion: ${completedTasksCount}/${tasks.length} (${taskCompletionRate}%)
- Urges Resisted: ${periodUrgesCount}
- Connection Window Kept: ${periodConnectionDays} days
- Interrupted Sessions: ${interruptedLogs.length}`;
  }, [
    language,
    todayKey,
    cleanMinutes,
    periodLogs,
    completedTasksCount,
    tasks.length,
    taskCompletionRate,
    periodUrgesCount,
    periodConnectionDays,
    interruptedLogs.length,
  ]);

  return (
    <div className="space-y-5">
      {/* Compact Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="w-10 h-10 rounded-xl bg-gradient-to-br from-amber-500 to-orange-500 text-white flex items-center justify-center shadow-sm shrink-0">
            <BarChart2 className="w-5 h-5" />
          </span>
          <div>
            <h1 className="text-2xl font-extrabold text-slate-900 dark:text-slate-50">
              {t(language, 'Analytics & Habits', 'অ্যানালিটিক্স ও অভ্যাস')}
            </h1>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex items-center gap-1 p-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-sm">
            {(['daily', 'weekly', 'monthly'] as const).map((p) => {
              const active = period === p;
              const label =
                p === 'daily'
                  ? t(language, 'Daily', 'দৈনিক')
                  : p === 'weekly'
                  ? t(language, 'Weekly', 'সাপ্তাহিক')
                  : t(language, 'Monthly', 'মাসিক');
              return (
                <button
                  key={p}
                  onClick={() => setPeriod(p)}
                  className={`relative z-10 px-3 py-1.5 text-xs font-bold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'text-white'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  {active && (
                    <motion.div
                      layoutId="analyticsPeriodPill"
                      transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                      className={`absolute inset-0 bg-gradient-to-r ${PERIOD_STYLES[p]} rounded-lg shadow-sm -z-10`}
                    />
                  )}
                  {label}
                </button>
              );
            })}
          </div>

          <button
            onClick={() => setShowReportModal(true)}
            className="btn-amber !px-3.5 !py-2 !text-xs"
          >
            <FileText className="w-3.5 h-3.5" />
            <span>{t(language, 'Report Card', 'রিপোর্ট কার্ড')}</span>
          </button>
        </div>
      </div>

      {/* Period Summary KPIs */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="surface-card p-5 border-t-4 border-t-blue-500">
          <div className="flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-300">
            <span className="w-7 h-7 rounded-lg bg-blue-100 dark:bg-blue-950/70 text-blue-600 dark:text-blue-400 flex items-center justify-center">
              <Activity className="w-4 h-4" />
            </span>
            <span>{t(language, 'Clean Focus Time', 'মনোযোগী পড়া')}</span>
          </div>
          <p className="text-3xl font-extrabold font-mono tabular-nums text-blue-600 dark:text-blue-400 mt-2">
            {cleanMinutes}m
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 font-mono tabular-nums">
            {periodLogs.filter((l) => l.completedCleanly).length}{' '}
            {t(language, 'uninterrupted sessions', 'নিরবচ্ছিন্ন সেশন')}
          </p>
        </div>

        <div className="surface-card p-5 border-t-4 border-t-emerald-500">
          <div className="flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-300">
            <span className="w-7 h-7 rounded-lg bg-emerald-100 dark:bg-emerald-950/70 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
              <Target className="w-4 h-4" />
            </span>
            <span>{t(language, 'Task Completion', 'টাস্ক সম্পন্ন')}</span>
          </div>
          <p className="text-3xl font-extrabold font-mono tabular-nums text-emerald-600 dark:text-emerald-400 mt-2">
            {taskCompletionRate}%
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 font-mono tabular-nums">
            {completedTasksCount} / {tasks.length} {t(language, 'goals finished', 'লক্ষ্য সম্পন্ন')}
          </p>
        </div>

        <div className="surface-card p-5 border-t-4 border-t-violet-500">
          <div className="flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-300">
            <span className="w-7 h-7 rounded-lg bg-violet-100 dark:bg-violet-950/70 text-violet-600 dark:text-violet-400 flex items-center justify-center">
              <ShieldCheck className="w-4 h-4" />
            </span>
            <span>{t(language, 'Urges Resisted', 'লোভ নিয়ন্ত্রণ')}</span>
          </div>
          <p className="text-3xl font-extrabold font-mono tabular-nums text-violet-600 dark:text-violet-400 mt-2">
            {periodUrgesCount}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {t(language, '15s urge-surfing wins', '১৫ সে. ধৈর্যে জয়')}
          </p>
        </div>

        <div className="surface-card p-5 border-t-4 border-t-rose-500">
          <div className="flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-300">
            <span className="w-7 h-7 rounded-lg bg-rose-100 dark:bg-rose-950/70 text-rose-600 dark:text-rose-400 flex items-center justify-center">
              <HeartHandshake className="w-4 h-4" />
            </span>
            <span>{t(language, 'Connection Discipline', 'সম্পর্ক শৃঙ্খলা')}</span>
          </div>
          <p className="text-3xl font-extrabold font-mono tabular-nums text-rose-600 dark:text-rose-400 mt-2">
            {periodConnectionDays}d
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {interruptedLogs.length} {t(language, 'interrupted sessions', 'বিঘ্নিত সেশন')}
          </p>
        </div>
      </section>

      {/* 7-Day Focus Bar Chart */}
      <section className="surface-card p-6 space-y-4 border-t-4 border-t-indigo-500">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white flex items-center justify-center shadow-sm">
              <BarChart2 className="w-4 h-4" />
            </span>
            <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
              {t(language, '7-Day Focus Trend (Minutes)', 'গত ৭ দিনের ফোকাস চার্ট (মিনিট)')}
            </h2>
          </div>
          <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
            {t(language, 'Peak', 'সর্বোচ্চ')}: {maxChartMin}m
          </span>
        </div>

        <div className="w-full overflow-x-auto">
          <svg viewBox="0 0 640 180" className="w-full min-w-[460px] h-44">
            <defs>
              <linearGradient id="focusBarGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#6366F1" />
                <stop offset="100%" stopColor="#06B6D4" />
              </linearGradient>
            </defs>
            {/* Baseline */}
            <line x1="24" y1="142" x2="616" y2="142" stroke="currentColor" className="text-slate-200 dark:text-slate-800" strokeWidth="1.5" />
            {last7DaysChart.map((d, idx) => {
              const slotW = 580 / 7;
              const x = 32 + idx * slotW + slotW * 0.2;
              const barW = slotW * 0.6;
              const barH = Math.max(4, Math.round((d.minutes / maxChartMin) * 110));
              const y = 142 - barH;
              return (
                <g key={d.key}>
                  <rect
                    x={x}
                    y={y}
                    width={barW}
                    height={barH}
                    rx="7"
                    fill={d.minutes > 0 ? 'url(#focusBarGrad)' : 'rgba(148,163,184,0.28)'}
                  />
                  <text
                    x={x + barW / 2}
                    y={y - 6}
                    textAnchor="middle"
                    className="fill-slate-700 dark:fill-slate-300 text-[11px] font-mono font-bold"
                  >
                    {d.minutes > 0 ? `${d.minutes}m` : ''}
                  </text>
                  <text
                    x={x + barW / 2}
                    y={162}
                    textAnchor="middle"
                    className="fill-slate-500 dark:fill-slate-400 text-[11px] font-semibold"
                  >
                    {d.label}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Habit Tracker & 12-Week Heatmap */}
        <section className="lg:col-span-7 surface-card p-6 space-y-5 border-t-4 border-t-emerald-500">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white flex items-center justify-center shadow-sm">
                <Flame className="w-4 h-4" />
              </span>
              <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                {t(language, '12-Week Habit Consistency Heatmap', '১২ সপ্তাহের অভ্যাস হিটম্যাপ')}
              </h2>
            </div>
            <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">
              <span>{t(language, 'Less', 'কম')}</span>
              <span className="w-3 h-3 rounded bg-slate-200 dark:bg-slate-800" />
              <span className="w-3 h-3 rounded bg-emerald-200 dark:bg-emerald-900" />
              <span className="w-3 h-3 rounded bg-emerald-400 dark:bg-emerald-700" />
              <span className="w-3 h-3 rounded bg-emerald-600 dark:bg-emerald-500" />
              <span>{t(language, 'More', 'বেশি')}</span>
            </div>
          </div>

          <div className="grid grid-cols-12 gap-1.5">
            {heatmapDays.map((day) => (
              <div
                key={day.key}
                title={day.key}
                className={`h-4 rounded transition-colors ${
                  day.count === 0
                    ? 'bg-slate-200/80 dark:bg-slate-800'
                    : day.count === 1
                    ? 'bg-emerald-200 dark:bg-emerald-900/70'
                    : day.count === 2
                    ? 'bg-emerald-400 dark:bg-emerald-700'
                    : day.count === 3
                    ? 'bg-emerald-500 dark:bg-emerald-600'
                    : 'bg-teal-600 dark:bg-emerald-500'
                }`}
              />
            ))}
          </div>

          <form onSubmit={handleCreateHabit} className="grid grid-cols-1 sm:grid-cols-4 gap-2 pt-2">
            <input
              type="text"
              value={habitTitle}
              onChange={(e) => setHabitTitle(e.target.value)}
              placeholder={t(language, 'New habit (e.g. No Reels before 8 PM)', 'নতুন অভ্যাস লিখুন...')}
              className="sm:col-span-2 rounded-xl border-2 border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:border-emerald-500 focus:outline-none"
            />
            <select
              value={habitCategory}
              onChange={(e) => setHabitCategory(e.target.value as HabitCategory)}
              className="rounded-xl border-2 border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2 py-2 text-xs text-slate-900 dark:text-slate-100 focus:border-emerald-500 focus:outline-none"
            >
              <option value="study">{t(language, 'Study', 'পড়াশোনা')}</option>
              <option value="digital_detox">{t(language, 'Digital Detox', 'ডিজিটাল ডিটক্স')}</option>
              <option value="sleep">{t(language, 'Sleep Guard', 'ঘুমের নিয়ম')}</option>
              <option value="health">{t(language, 'Health', 'স্বাস্থ্য')}</option>
            </select>
            <div className="flex gap-2">
              <input
                type="number"
                min={1}
                max={7}
                value={habitTarget}
                onChange={(e) => setHabitTarget(Number(e.target.value))}
                className="w-14 rounded-xl border-2 border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2 py-2 text-xs font-mono text-slate-900 dark:text-slate-100"
                title={t(language, 'Days per week target', 'সপ্তাহে কত দিন')}
              />
              <button type="submit" className="btn-emerald flex-1 !px-3 !py-2 !text-xs">
                <Plus className="w-3.5 h-3.5" />
                <span>{t(language, 'Add', 'যোগ')}</span>
              </button>
            </div>
          </form>

          <div className="space-y-2">
            {habits.map((h) => {
              const doneToday = h.completedDates.includes(todayKey);
              const streak = computeHabitStreak(h.completedDates, todayKey);
              return (
                <div
                  key={h.id}
                  className={`p-3 rounded-xl border flex items-center justify-between gap-3 transition-colors ${
                    doneToday
                      ? 'bg-emerald-50/80 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-900'
                      : 'bg-slate-50/70 dark:bg-slate-800/35 border-slate-200/80 dark:border-slate-800'
                  }`}
                >
                  <button
                    onClick={() => onToggleHabitDate(h.id, todayKey)}
                    className="flex items-center gap-3 text-left cursor-pointer"
                  >
                    {doneToday ? (
                      <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    ) : (
                      <Circle className="w-5 h-5 text-slate-400 dark:text-slate-500 shrink-0" />
                    )}
                    <div className="space-y-1">
                      <p className="text-sm font-bold text-slate-900 dark:text-slate-100">
                        {h.title}
                      </p>
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span
                          className={`px-2 py-0.5 rounded-md font-bold capitalize ${
                            CATEGORY_CHIP[h.category]
                          }`}
                        >
                          {h.category.replace('_', ' ')}
                        </span>
                        <span className="font-mono tabular-nums font-bold text-amber-600 dark:text-amber-400">
                          {streak}d {t(language, 'streak', 'স্ট্রিক')}
                        </span>
                        <span className="text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                          · {h.targetPerWeek}d/wk · {h.completedDates.length}{' '}
                          {t(language, 'check-ins', 'দিন')}
                        </span>
                      </div>
                    </div>
                  </button>
                  <button
                    onClick={() => onDeleteHabit(h.id)}
                    className="p-2 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer"
                    aria-label={t(language, 'Delete habit', 'অভ্যাস মুছুন')}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              );
            })}
          </div>
        </section>

        {/* Distraction Impact + AI Digital Balance Coach */}
        <div className="lg:col-span-5 space-y-6">
          <section className="surface-card p-6 space-y-4 border-t-4 border-t-rose-500">
            <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
              {t(language, 'Distraction & Relationship Impact Audit', 'সময় নষ্ট ও বিঘ্নের বিশ্লেষণ')}
            </h2>
            <div className="space-y-3.5 text-xs">
              {[
                {
                  key: 'social_media',
                  label: t(language, 'Social Media / Short Video', 'সোশ্যাল মিডিয়া / রিলস'),
                  barClass: 'from-rose-500 to-pink-600',
                },
                {
                  key: 'relationship_chat',
                  label: t(language, 'Messaging / Relationship Chat', 'চ্যাটিং ও ব্যক্তিগত মেসেজ'),
                  barClass: 'from-violet-500 to-purple-600',
                },
                {
                  key: 'fatigue',
                  label: t(language, 'Fatigue / Burnout', 'ক্লান্তি ও মানসিক চাপ'),
                  barClass: 'from-amber-500 to-orange-500',
                },
                {
                  key: 'other',
                  label: t(language, 'Other Interruptions', 'অন্যান্য বিঘ্ন'),
                  barClass: 'from-sky-500 to-cyan-500',
                },
              ].map((row) => {
                const mins = distractionBreakdown[row.key] || 0;
                const pct = Math.min(
                  100,
                  Math.round((mins / Math.max(1, cleanMinutes + mins)) * 100)
                );
                return (
                  <div key={row.key} className="space-y-1.5">
                    <div className="flex justify-between text-slate-700 dark:text-slate-300">
                      <span className="font-bold">{row.label}</span>
                      <span className="font-mono tabular-nums font-bold">{mins}m</span>
                    </div>
                    <div className="h-2.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className={`h-full bg-gradient-to-r ${row.barClass} rounded-full transition-all duration-300`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          <section className="surface-card p-6 space-y-4 border-t-4 border-t-violet-500 bg-gradient-to-br from-violet-50/50 via-white to-indigo-50/40 dark:from-violet-950/20 dark:via-slate-900 dark:to-indigo-950/20">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                {t(language, 'AI Balance & Study Coach', 'এআই স্টাডি ও ব্যালেন্স কোচ')}
              </h2>
              <button
                onClick={handleGenerateInsights}
                disabled={insightLoading}
                className="btn-violet !px-3.5 !py-2 !text-xs"
              >
                {insightLoading ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Sparkles className="w-3.5 h-3.5" />
                )}
                <span>{t(language, 'Analyze Week', 'সপ্তাহ বিশ্লেষণ')}</span>
              </button>
            </div>

            {insightError && <p className="text-xs font-medium text-rose-600">{insightError}</p>}

            {insights.length === 0 ? (
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                {t(
                  language,
                  'Get tailored recommendations on balancing academics, screen habits, and social boundaries based on your logged data.',
                  'আপনার পড়াশোনা, স্ক্রিন ব্যবহার ও সামাজিক সময়সীমার ওপর ভিত্তি করে ব্যক্তিগত পরামর্শ পান।'
                )}
              </p>
            ) : (
              <div className="space-y-2.5">
                {insights.map((item, i) => (
                  <div
                    key={i}
                    className="p-3.5 rounded-xl bg-violet-100/60 dark:bg-violet-950/40 border border-violet-200 dark:border-violet-800 space-y-1"
                  >
                    <p className="text-sm font-bold text-violet-950 dark:text-violet-200">
                      {item.title}
                    </p>
                    <p className="text-xs text-slate-700 dark:text-slate-300">{item.action}</p>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>

      {/* Weekly Report Card Modal */}
      {showReportModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="surface-card max-w-lg w-full p-6 space-y-4 border-t-4 border-t-amber-500">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-lg font-extrabold text-slate-900 dark:text-slate-100">
                {t(language, 'Weekly Academic & Focus Report Card', 'সাপ্তাহিক অগ্রগতি রিপোর্ট কার্ড')}
              </h3>
              <button
                onClick={() => setShowReportModal(false)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-2 text-sm font-mono">
              <p className="font-bold text-indigo-600 dark:text-indigo-400">ScholarFlow · {todayKey}</p>
              <div className="grid grid-cols-2 gap-2 text-xs pt-1">
                <div>
                  <span className="text-slate-500">{t(language, 'Focus Minutes', 'ফোকাস সময়')}:</span>{' '}
                  <strong className="text-slate-900 dark:text-white">{cleanMinutes}m</strong>
                </div>
                <div>
                  <span className="text-slate-500">{t(language, 'Tasks Done', 'কাজ সম্পন্ন')}:</span>{' '}
                  <strong className="text-slate-900 dark:text-white">{taskCompletionRate}%</strong>
                </div>
                <div>
                  <span className="text-slate-500">{t(language, 'Urges Resisted', 'লোভ জয়')}:</span>{' '}
                  <strong className="text-slate-900 dark:text-white">{periodUrgesCount}</strong>
                </div>
                <div>
                  <span className="text-slate-500">{t(language, 'Window Kept', 'সময় রক্ষা')}:</span>{' '}
                  <strong className="text-slate-900 dark:text-white">{periodConnectionDays}d</strong>
                </div>
              </div>
              {habits.length > 0 && (
                <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-1 text-xs">
                  <p className="font-bold text-slate-700 dark:text-slate-300">
                    {t(language, 'Top Habit Streaks', 'সেরা অভ্যাস স্ট্রিক')}:
                  </p>
                  {habits.slice(0, 4).map((h) => (
                    <div key={h.id} className="flex justify-between">
                      <span className="truncate">{h.title}</span>
                      <span className="font-bold text-emerald-600 dark:text-emerald-400">
                        {computeHabitStreak(h.completedDates, todayKey)}d
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="flex flex-wrap justify-end gap-2">
              <button
                onClick={() => {
                  navigator.clipboard?.writeText(reportSummaryText);
                  setCopiedReport(true);
                  setTimeout(() => setCopiedReport(false), 1800);
                }}
                className="btn-secondary !px-3.5 !py-2 !text-xs"
              >
                {copiedReport ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                <span>
                  {copiedReport
                    ? t(language, 'Copied!', 'কপি হয়েছে!')
                    : t(language, 'Copy Summary', 'সারাংশ কপি')}
                </span>
              </button>
              <button onClick={() => window.print()} className="btn-primary !px-3.5 !py-2 !text-xs">
                <Printer className="w-3.5 h-3.5" />
                <span>{t(language, 'Print / Save PDF', 'প্রিন্ট / পিডিএফ')}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
