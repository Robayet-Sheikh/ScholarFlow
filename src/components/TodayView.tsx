import React, { useState } from 'react';
import { motion } from 'motion/react';
import {
  ArrowRight,
  Calendar,
  CheckCircle2,
  Circle,
  Clock,
  Flag,
  Flame,
  ListTodo,
  Play,
  Plus,
  Shield,
  Sparkles,
  Star,
  Target,
} from 'lucide-react';
import { EmptyDeskIllustration } from './Illustrations';
import { t } from '../lib/i18n';
import type {
  AcademicTask,
  AppLanguage,
  AppTab,
  FocusLog,
  Habit,
  HubSection,
  TaskMeta,
  TimetableSlot,
  UrgeLog,
  UserProfile,
  WeekdayKey,
} from '../types';

interface TodayViewProps {
  language: AppLanguage;
  profile: UserProfile;
  tasks: AcademicTask[];
  habits: Habit[];
  focusLogs: FocusLog[];
  urgesResisted: UrgeLog[];
  timetableSlots: TimetableSlot[];
  taskMeta: Record<string, TaskMeta>;
  onNavigate: (tab: AppTab, hubSection?: HubSection) => void;
  onStartFocusForTask: (taskTitle: string) => void;
  onQuickAddTask: (title: string, courseCode: string) => Promise<void>;
  onToggleTaskStatus: (task: AcademicTask) => void;
  onToggleTaskStar: (taskId: string) => void;
  onToggleHabitToday: (habitId: string) => void;
  onLoadStarter: () => void;
}

const JS_DAY_TO_WEEKDAY: WeekdayKey[] = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export const TodayView: React.FC<TodayViewProps> = ({
  language,
  profile,
  tasks,
  habits,
  focusLogs,
  urgesResisted,
  timetableSlots,
  taskMeta,
  onNavigate,
  onStartFocusForTask,
  onQuickAddTask,
  onToggleTaskStatus,
  onToggleTaskStar,
  onToggleHabitToday,
  onLoadStarter,
}) => {
  const [quickTitle, setQuickTitle] = useState('');
  const [quickCourse, setQuickCourse] = useState('');

  const now = new Date();
  const todayKey = now.toISOString().slice(0, 10);
  const todayWeekday = JS_DAY_TO_WEEKDAY[now.getDay()];

  const todayFocusMinutes = focusLogs
    .filter((l) => l.dateKey === todayKey && l.completedCleanly)
    .reduce((sum, l) => sum + l.durationMinutes, 0);

  const focusRatio = Math.min(
    100,
    Math.round((todayFocusMinutes / Math.max(1, profile.dailyFocusGoalMinutes)) * 100)
  );

  const openTasks = tasks.filter((tItem) => tItem.status !== 'completed');
  const overdueCount = openTasks.filter((tItem) => tItem.dueDate < todayKey).length;

  // Prioritize starred tasks & tasks due today/overdue
  const priorityTasks = openTasks
    .slice()
    .sort((a, b) => {
      const starA = taskMeta[a.id]?.starred ? 1 : 0;
      const starB = taskMeta[b.id]?.starred ? 1 : 0;
      if (starA !== starB) return starB - starA;
      const prioScore = (id: string) => {
        const p = taskMeta[id]?.priority;
        return p === 'high' ? 3 : p === 'medium' ? 2 : 1;
      };
      if (a.dueDate !== b.dueDate) return a.dueDate.localeCompare(b.dueDate);
      return prioScore(b.id) - prioScore(a.id);
    })
    .slice(0, 5);

  const completedHabitsToday = habits.filter((h) => h.completedDates.includes(todayKey)).length;
  const todayClasses = timetableSlots
    .filter((s) => s.day === todayWeekday)
    .sort((a, b) => a.startTime.localeCompare(b.startTime));

  const todayUrgesCount = urgesResisted.filter((u) => u.dateKey === todayKey).length;
  const isEmptyWorkspace = tasks.length === 0 && habits.length === 0;

  const handleQuickAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickTitle.trim()) return;
    await onQuickAddTask(quickTitle.trim(), quickCourse.trim() || 'GEN');
    setQuickTitle('');
    setQuickCourse('');
  };

  return (
    <div className="space-y-6">
      {/* Compact, Airy Welcome Strip */}
      <section className="surface-card p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <p className="text-xs font-bold text-indigo-600 dark:text-indigo-400">
            {now.toLocaleDateString(language === 'bn' ? 'bn-BD' : undefined, {
              weekday: 'long',
              month: 'short',
              day: 'numeric',
            })}
          </p>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-slate-50 text-balance">
            {t(language, 'Ready for a calm study day', 'আজকের পড়াশোনার জন্য প্রস্তুত')}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button onClick={() => onNavigate('focus')} className="btn-violet min-h-[44px]">
            <Shield className="w-4 h-4" />
            <span>{t(language, 'Start Focus', 'ফোকাস শুরু')}</span>
          </button>
          <button onClick={() => onNavigate('todo')} className="btn-secondary min-h-[44px]">
            <ListTodo className="w-4 h-4 text-sky-600 dark:text-sky-400" />
            <span>{t(language, 'All To-Dos', 'সব কাজ')}</span>
          </button>
        </div>
      </section>

      {/* Zero-Confusion Onboarding for Brand-New Users */}
      {isEmptyWorkspace && (
        <section className="surface-card p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-base font-extrabold text-slate-900 dark:text-slate-100">
              {t(language, 'Quick Setup (30 Seconds)', 'দ্রুত শুরু করুন (৩০ সেকেন্ড)')}
            </h2>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <button
              onClick={() => onNavigate('todo')}
              className="p-4 rounded-xl border border-sky-200 dark:border-sky-900/70 bg-sky-50/60 dark:bg-sky-950/30 hover:border-sky-400 text-left flex items-center gap-3.5 transition-all cursor-pointer min-h-[72px]"
            >
              <span className="w-11 h-11 rounded-xl bg-gradient-to-br from-sky-500 to-cyan-600 text-white flex items-center justify-center shrink-0 shadow-sm">
                <Plus className="w-5 h-5" />
              </span>
              <div>
                <p className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  {t(language, '1. Add First To-Do', '১. প্রথম কাজ যোগ করুন')}
                </p>
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  {t(language, 'Assignments or daily goals', 'অ্যাসাইনমেন্ট বা দৈনিক লক্ষ্য')}
                </p>
              </div>
            </button>

            <button
              onClick={() => onNavigate('hub', 'routine')}
              className="p-4 rounded-xl border border-emerald-200 dark:border-emerald-900/70 bg-emerald-50/60 dark:bg-emerald-950/30 hover:border-emerald-400 text-left flex items-center gap-3.5 transition-all cursor-pointer min-h-[72px]"
            >
              <span className="w-11 h-11 rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white flex items-center justify-center shrink-0 shadow-sm">
                <Calendar className="w-5 h-5" />
              </span>
              <div>
                <p className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  {t(language, '2. Set Class Routine', '২. ক্লাস রুটিন সেট করুন')}
                </p>
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  {t(language, 'Weekly classes & CGPA', 'সাপ্তাহিক ক্লাস ও সিজিপিএ')}
                </p>
              </div>
            </button>

            <button
              onClick={onLoadStarter}
              className="p-4 rounded-xl border border-amber-200 dark:border-amber-900/70 bg-amber-50/60 dark:bg-amber-950/30 hover:border-amber-400 text-left flex items-center gap-3.5 transition-all cursor-pointer min-h-[72px]"
            >
              <span className="w-11 h-11 rounded-xl bg-gradient-to-br from-amber-500 to-orange-500 text-white flex items-center justify-center shrink-0 shadow-sm">
                <Sparkles className="w-5 h-5" />
              </span>
              <div>
                <p className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  {t(language, '3. Try Demo Semester', '৩. ডেমো ডেটা লোড করুন')}
                </p>
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  {t(language, 'Explore with sample tasks', 'নমুনা কাজ ও নোট দেখুন')}
                </p>
              </div>
            </button>
          </div>
        </section>
      )}

      {/* 3 Crisp Icon Metric Tiles */}
      <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <button
          onClick={() => onNavigate('focus')}
          className="surface-card p-5 text-left hover:border-indigo-300 dark:hover:border-indigo-700 transition-colors cursor-pointer space-y-3"
        >
          <div className="flex items-center justify-between">
            <span className="w-10 h-10 rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white flex items-center justify-center shadow-sm">
              <Target className="w-5 h-5" />
            </span>
            <span className="text-xs font-mono font-bold tabular-nums text-indigo-600 dark:text-indigo-400">
              {focusRatio}%
            </span>
          </div>
          <div>
            <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              {t(language, 'Focus Today', 'আজকের ফোকাস')}
            </p>
            <p className="text-2xl font-extrabold font-mono tabular-nums text-slate-900 dark:text-slate-100">
              {todayFocusMinutes}m{' '}
              <span className="text-sm font-normal text-slate-500">/ {profile.dailyFocusGoalMinutes}m</span>
            </p>
          </div>
          <div className="h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-blue-600 to-indigo-600 transition-all duration-300"
              style={{ width: `${focusRatio}%` }}
            />
          </div>
        </button>

        <button
          onClick={() => onNavigate('todo')}
          className="surface-card p-5 text-left hover:border-sky-300 dark:hover:border-sky-700 transition-colors cursor-pointer space-y-3"
        >
          <div className="flex items-center justify-between">
            <span className="w-10 h-10 rounded-xl bg-gradient-to-br from-sky-500 to-cyan-600 text-white flex items-center justify-center shadow-sm">
              <ListTodo className="w-5 h-5" />
            </span>
            {overdueCount > 0 && (
              <span className="text-xs font-bold text-rose-600 dark:text-rose-400">
                {overdueCount} {t(language, 'overdue', 'বকেয়া')}
              </span>
            )}
          </div>
          <div>
            <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              {t(language, 'Open To-Dos', 'বাকি কাজ')}
            </p>
            <p className="text-2xl font-extrabold font-mono tabular-nums text-slate-900 dark:text-slate-100">
              {openTasks.length}
            </p>
          </div>
        </button>

        <button
          onClick={() => onNavigate('hub', 'analytics')}
          className="surface-card p-5 text-left hover:border-emerald-300 dark:hover:border-emerald-700 transition-colors cursor-pointer space-y-3"
        >
          <div className="flex items-center justify-between">
            <span className="w-10 h-10 rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white flex items-center justify-center shadow-sm">
              <Flame className="w-5 h-5" />
            </span>
            <span className="text-xs font-mono font-bold tabular-nums text-violet-600 dark:text-violet-400">
              {todayUrgesCount} {t(language, 'urges resisted', 'লোভ জয়')}
            </span>
          </div>
          <div>
            <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              {t(language, 'Habits Done', 'আজকের অভ্যাস')}
            </p>
            <p className="text-2xl font-extrabold font-mono tabular-nums text-slate-900 dark:text-slate-100">
              {completedHabitsToday}{' '}
              <span className="text-sm font-normal text-slate-500">/ {habits.length}</span>
            </p>
          </div>
        </button>
      </section>

      {/* Main 2-Column Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Focus-Ready Today's To-Dos */}
        <section className="lg:col-span-7 surface-card p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Star className="w-5 h-5 text-amber-500 fill-amber-500" />
              <h2 className="text-lg font-extrabold text-slate-900 dark:text-slate-100">
                {t(language, "Today's To-Do List", 'আজকের জরুরি টু-ডু')}
              </h2>
            </div>
            <button
              onClick={() => onNavigate('todo')}
              className="inline-flex items-center gap-1 text-xs font-bold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer whitespace-nowrap shrink-0"
            >
              <span>{t(language, 'Manage All', 'সব দেখুন')}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <form onSubmit={handleQuickAdd} className="flex flex-wrap sm:flex-nowrap gap-2">
            <input
              type="text"
              value={quickTitle}
              onChange={(e) => setQuickTitle(e.target.value)}
              placeholder={t(language, 'Add a task for today...', 'আজকের নতুন কাজ লিখুন...')}
              className="flex-1 min-w-[180px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:border-sky-500 focus:outline-none"
            />
            <input
              type="text"
              value={quickCourse}
              onChange={(e) => setQuickCourse(e.target.value)}
              placeholder={t(language, 'Course', 'কোর্স')}
              className="w-24 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2.5 text-xs font-mono text-slate-900 dark:text-slate-100 focus:border-sky-500 focus:outline-none"
            />
            <button type="submit" className="btn-primary !px-4 !py-2.5 !text-xs min-h-[44px]">
              <Plus className="w-4 h-4" />
              <span>{t(language, 'Add', 'যোগ')}</span>
            </button>
          </form>

          {priorityTasks.length === 0 ? (
            <div className="py-6 flex flex-col items-center text-center space-y-2 border-t border-slate-100 dark:border-slate-800">
              <EmptyDeskIllustration className="w-20 h-20" />
              <p className="text-sm font-medium text-slate-500 dark:text-slate-400">
                {t(language, 'All caught up! Add a task above or take a break.', 'সব কাজ শেষ! নতুন কাজ যোগ করুন বা বিশ্রাম নিন।')}
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {priorityTasks.map((task) => {
                const meta = taskMeta[task.id];
                const isOverdue = task.dueDate < todayKey;
                const priority = meta?.priority ?? 'medium';
                const starred = Boolean(meta?.starred);
                const doneSub = task.subtasks.filter((s) => s.done).length;

                return (
                  <motion.div
                    key={task.id}
                    whileTap={{ scale: 0.99 }}
                    className="py-3 flex items-center justify-between gap-2 group"
                  >
                    <button
                      onClick={() => onToggleTaskStatus(task)}
                      className="flex items-center gap-3 text-left min-h-[44px] flex-1 min-w-0 cursor-pointer"
                    >
                      {task.status === 'completed' ? (
                        <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0" />
                      ) : (
                        <Circle className="w-5 h-5 text-slate-400 dark:text-slate-500 group-hover:text-indigo-600 shrink-0 transition-colors" />
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <Flag
                            className={`w-3.5 h-3.5 shrink-0 ${
                              priority === 'high'
                                ? 'text-rose-500 fill-rose-500'
                                : priority === 'medium'
                                ? 'text-amber-500'
                                : 'text-slate-400'
                            }`}
                          />
                          <p className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                            {task.title}
                          </p>
                        </div>
                        <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                          <span className="font-mono font-semibold text-indigo-600 dark:text-indigo-400">
                            {task.courseCode}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span
                            className={`font-mono tabular-nums ${
                              isOverdue ? 'text-rose-600 dark:text-rose-400 font-bold' : ''
                            }`}
                          >
                            {task.dueDate}
                          </span>
                          {task.subtasks.length > 0 && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono tabular-nums">
                                {doneSub}/{task.subtasks.length}
                              </span>
                            </>
                          )}
                        </div>
                      </div>
                    </button>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        onClick={() => onToggleTaskStar(task.id)}
                        className="p-2 rounded-lg hover:bg-amber-50 dark:hover:bg-amber-950/40 transition-colors cursor-pointer min-h-[40px] min-w-[40px] flex items-center justify-center"
                        aria-label={t(language, 'Pin task', 'পিন করুন')}
                      >
                        <Star
                          className={`w-4 h-4 ${
                            starred ? 'text-amber-500 fill-amber-500' : 'text-slate-300 dark:text-slate-600'
                          }`}
                        />
                      </button>
                      <button
                        onClick={() => onStartFocusForTask(task.title)}
                        className="p-2 rounded-lg bg-violet-50 dark:bg-violet-950/50 text-violet-600 dark:text-violet-300 hover:bg-violet-100 dark:hover:bg-violet-900/60 transition-colors cursor-pointer min-h-[40px] min-w-[40px] flex items-center justify-center"
                        title={t(language, 'Focus on this task', 'এই কাজে ফোকাস করুন')}
                        aria-label={t(language, 'Focus on this task', 'এই কাজে ফোকাস করুন')}
                      >
                        <Play className="w-4 h-4 fill-current" />
                      </button>
                    </div>
                  </motion.div>
                );
              })}
            </div>
          )}
        </section>

        {/* Right Column: Habits + Today's Classes */}
        <div className="lg:col-span-5 space-y-6">
          <section className="surface-card p-5 sm:p-6 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <Flame className="w-5 h-5 text-emerald-500" />
                <h2 className="text-lg font-extrabold text-slate-900 dark:text-slate-100">
                  {t(language, 'Daily Habits', 'দৈনিক অভ্যাস')}
                </h2>
              </div>
              <button
                onClick={() => onNavigate('hub', 'analytics')}
                className="text-xs font-bold text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer"
              >
                {t(language, 'Stats', 'রিপোর্ট')}
              </button>
            </div>

            {habits.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400 py-3">
                {t(language, 'Add study or sleep habits inside Campus Hub → Analytics.', 'ক্যাম্পাস হাব → অ্যানালিটিক্স থেকে অভ্যাস যোগ করুন।')}
              </p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {habits.map((habit) => {
                  const done = habit.completedDates.includes(todayKey);
                  return (
                    <button
                      key={habit.id}
                      onClick={() => onToggleHabitToday(habit.id)}
                      className="w-full py-2.5 flex items-center gap-3 text-left min-h-[44px] cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/40 px-2 -mx-2 rounded-xl transition-colors"
                    >
                      {done ? (
                        <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                      ) : (
                        <Circle className="w-5 h-5 text-slate-400 dark:text-slate-500 shrink-0" />
                      )}
                      <span
                        className={`text-sm font-semibold flex-1 truncate ${
                          done ? 'line-through text-slate-400' : 'text-slate-900 dark:text-slate-100'
                        }`}
                      >
                        {habit.title}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </section>

          <section className="surface-card p-5 sm:p-6 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <Clock className="w-5 h-5 text-sky-500" />
                <h2 className="text-lg font-extrabold text-slate-900 dark:text-slate-100">
                  {t(language, "Today's Classes", 'আজকের ক্লাস')} ({todayWeekday})
                </h2>
              </div>
              <button
                onClick={() => onNavigate('hub', 'routine')}
                className="text-xs font-bold text-sky-600 dark:text-sky-400 hover:underline cursor-pointer"
              >
                {t(language, 'Routine', 'রুটিন')}
              </button>
            </div>

            {todayClasses.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400 py-2">
                {t(language, 'No classes scheduled today.', 'আজ কোনো ক্লাস সেট করা নেই।')}
              </p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {todayClasses.map((slot) => (
                  <div key={slot.id} className="py-2.5 flex items-center justify-between gap-3 text-sm">
                    <span className="font-mono font-bold text-slate-900 dark:text-slate-100">
                      {slot.courseCode}
                    </span>
                    <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                      {slot.startTime}–{slot.endTime} · {slot.room}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
};
