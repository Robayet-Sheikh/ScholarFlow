import { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import {
  BookOpen,
  Calculator,
  CheckSquare,
  Languages,
  LayoutDashboard,
  LayoutGrid,
  LogIn,
  LogOut,
  Moon,
  Palette,
  Shield,
  Sun,
} from 'lucide-react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { TodayView } from './components/TodayView';
import { TodoView } from './components/TodoView';
import { FocusView } from './components/FocusView';
import { StudyLabView } from './components/StudyLabView';
import { CampusHubView } from './components/CampusHubView';
import { QuickToolsDrawer } from './components/QuickToolsDrawer';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton';
import { useScholarStore } from './hooks/useScholarStore';
import { NAV_META, THEME_OPTIONS, t } from './lib/i18n';
import {
  connectGoogleCalendar,
  getCachedCalendarToken,
  initCalendarAuthListener,
  signInPrimaryAccount,
  signOutPrimaryAccount,
} from './lib/firebase';
import { fetchUpcomingCalendarEvents, pushTaskToGoogleCalendar } from './lib/calendarApi';
import type { AcademicTask, AppTab, CalendarEventItem, HubSection } from './types';

interface NavItemConfig {
  id: AppTab;
  icon: typeof LayoutDashboard;
  activeGradient: string;
  activeShadow: string;
  iconBg: string;
  mobileActiveText: string;
  mobileActiveBg: string;
}

const NAV_ITEMS: NavItemConfig[] = [
  {
    id: 'today',
    icon: LayoutDashboard,
    activeGradient: 'from-blue-600 to-indigo-600',
    activeShadow: 'shadow-[0_6px_18px_-4px_rgba(79,70,229,0.45)]',
    iconBg: 'bg-blue-100 text-blue-600 dark:bg-blue-950/70 dark:text-blue-400',
    mobileActiveText: 'text-blue-600 dark:text-blue-400',
    mobileActiveBg: 'bg-blue-100 dark:bg-blue-950/70',
  },
  {
    id: 'todo',
    icon: CheckSquare,
    activeGradient: 'from-sky-500 to-cyan-600',
    activeShadow: 'shadow-[0_6px_18px_-4px_rgba(14,165,233,0.45)]',
    iconBg: 'bg-sky-100 text-sky-600 dark:bg-sky-950/70 dark:text-sky-400',
    mobileActiveText: 'text-sky-600 dark:text-sky-400',
    mobileActiveBg: 'bg-sky-100 dark:bg-sky-950/70',
  },
  {
    id: 'focus',
    icon: Shield,
    activeGradient: 'from-violet-600 to-purple-600',
    activeShadow: 'shadow-[0_6px_18px_-4px_rgba(124,58,237,0.45)]',
    iconBg: 'bg-violet-100 text-violet-600 dark:bg-violet-950/70 dark:text-violet-400',
    mobileActiveText: 'text-violet-600 dark:text-violet-400',
    mobileActiveBg: 'bg-violet-100 dark:bg-violet-950/70',
  },
  {
    id: 'lab',
    icon: BookOpen,
    activeGradient: 'from-emerald-500 to-teal-600',
    activeShadow: 'shadow-[0_6px_18px_-4px_rgba(16,185,129,0.45)]',
    iconBg: 'bg-emerald-100 text-emerald-600 dark:bg-emerald-950/70 dark:text-emerald-400',
    mobileActiveText: 'text-emerald-600 dark:text-emerald-400',
    mobileActiveBg: 'bg-emerald-100 dark:bg-emerald-950/70',
  },
  {
    id: 'hub',
    icon: LayoutGrid,
    activeGradient: 'from-amber-500 to-orange-500',
    activeShadow: 'shadow-[0_6px_18px_-4px_rgba(245,158,11,0.45)]',
    iconBg: 'bg-amber-100 text-amber-600 dark:bg-amber-950/70 dark:text-amber-400',
    mobileActiveText: 'text-amber-600 dark:text-amber-400',
    mobileActiveBg: 'bg-amber-100 dark:bg-amber-950/70',
  },
];

function ScholarFlowApp() {
  const store = useScholarStore();
  const [activeTab, setActiveTab] = useState<AppTab>('today');
  const [hubSection, setHubSection] = useState<HubSection>('menu');
  const [focusedTaskTitle, setFocusedTaskTitle] = useState<string | null>(null);
  const [toolsOpen, setToolsOpen] = useState(false);

  const [darkMode, setDarkMode] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return localStorage.getItem('scholarflow_theme') === 'dark';
  });

  const [calendarToken, setCalendarToken] = useState<string | null>(() => getCachedCalendarToken());
  const [calendarEvents, setCalendarEvents] = useState<CalendarEventItem[]>([]);
  const [authError, setAuthError] = useState('');

  const language = store.extras.language;
  const activeTheme =
    THEME_OPTIONS.find((opt) => opt.id === store.extras.themePreset) ?? THEME_OPTIONS[0];

  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) {
      root.classList.add('dark');
      localStorage.setItem('scholarflow_theme', 'dark');
    } else {
      root.classList.remove('dark');
      localStorage.setItem('scholarflow_theme', 'light');
    }
  }, [darkMode]);

  useEffect(() => {
    const root = document.documentElement;
    root.lang = language;
    root.dataset.lang = language;
  }, [language]);

  useEffect(() => {
    const unsub = initCalendarAuthListener(
      (token) => setCalendarToken(token),
      () => {
        setCalendarToken(null);
        setCalendarEvents([]);
      }
    );
    return () => unsub();
  }, []);

  const handleNavigate = (tab: AppTab, section?: HubSection) => {
    setActiveTab(tab);
    if (tab === 'hub') {
      setHubSection(section ?? 'menu');
    }
  };

  const handleStartFocusForTask = (taskTitle: string) => {
    setFocusedTaskTitle(taskTitle);
    setActiveTab('focus');
  };

  const handleSignIn = async () => {
    setAuthError('');
    try {
      await signInPrimaryAccount();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Google Sign-In failed.');
    }
  };

  const handleConnectCalendar = async () => {
    setAuthError('');
    try {
      const token = await connectGoogleCalendar();
      setCalendarToken(token);
      const events = await fetchUpcomingCalendarEvents(token);
      setCalendarEvents(events);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Google Calendar connection failed.');
    }
  };

  const handleRefreshCalendar = async () => {
    if (!calendarToken) {
      await handleConnectCalendar();
      return;
    }
    try {
      const events = await fetchUpcomingCalendarEvents(calendarToken);
      setCalendarEvents(events);
    } catch {
      await handleConnectCalendar();
    }
  };

  const handlePushTaskToCalendar = async (task: AcademicTask) => {
    let token = calendarToken;
    if (!token) {
      token = await connectGoogleCalendar();
      setCalendarToken(token);
    }
    const eventId = await pushTaskToGoogleCalendar(token, task);
    await store.updateTask(task.id, { calendarEventId: eventId });
    await handleRefreshCalendar();
  };

  const handleQuickAddTodayTask = async (title: string, courseCode: string) => {
    const todayKey = new Date().toISOString().slice(0, 10);
    await store.addTask({
      title,
      courseCode,
      dueDate: todayKey,
      weightagePercent: 10,
      goalHorizon: 'daily',
      parentGoalId: '',
      status: 'todo',
      subtasks: [],
    });
  };

  const handleCycleTheme = () => {
    const idx = THEME_OPTIONS.findIndex((o) => o.id === store.extras.themePreset);
    const next = THEME_OPTIONS[(idx + 1) % THEME_OPTIONS.length];
    store.setThemePreset(next.id);
  };

  const todayKey = new Date().toISOString().slice(0, 10);
  const openTasksCount = store.tasks.filter((tItem) => tItem.status !== 'completed').length;
  const activeNav = NAV_ITEMS.find((i) => i.id === activeTab) ?? NAV_ITEMS[0];
  const activeNavText = NAV_META[activeNav.id][language];
  const ActiveIcon = activeNav.icon;

  return (
    <div
      className={`min-h-screen bg-gradient-to-br ${activeTheme.canvasLight} ${activeTheme.canvasDark} text-slate-900 dark:text-slate-100 flex transition-colors duration-300`}
    >
      {/* Desktop Sidebar: 5 Streamlined Destinations */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-r border-slate-200/90 dark:border-slate-800 px-4 py-6 justify-between shadow-[4px_0_24px_-12px_rgba(15,23,42,0.06)]">
        <div className="space-y-6">
          <div className="px-2 flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-blue-600 via-indigo-600 to-violet-600 p-1 shadow-sm flex items-center justify-center shrink-0">
              <img src="/icon.svg" alt="" className="w-full h-full rounded-lg" />
            </div>
            <div>
              <span className="block text-lg font-extrabold font-display tracking-tight bg-gradient-to-r from-blue-700 via-indigo-600 to-violet-600 dark:from-blue-400 dark:via-indigo-300 dark:to-violet-400 bg-clip-text text-transparent">
                ScholarFlow
              </span>
            </div>
          </div>

          <nav aria-label="Primary navigation" className="space-y-1.5">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              const meta = NAV_META[item.id][language];
              return (
                <button
                  key={item.id}
                  onClick={() => handleNavigate(item.id)}
                  className={`relative w-full flex items-center justify-between gap-2.5 px-3 py-2.5 text-sm rounded-xl transition-all whitespace-nowrap cursor-pointer ${
                    active
                      ? `bg-gradient-to-r ${item.activeGradient} text-white font-bold ${item.activeShadow}`
                      : 'text-slate-700 dark:text-slate-300 font-semibold hover:bg-slate-100/90 dark:hover:bg-slate-800/70'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 transition-colors ${
                        active ? 'bg-white/20 text-white' : item.iconBg
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                    </span>
                    <div className="text-left min-w-0">
                      <span className="block leading-tight truncate">{meta.label}</span>
                      <span
                        className={`block text-[10px] font-normal truncate ${
                          active ? 'text-white/85' : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {meta.hint}
                      </span>
                    </div>
                  </div>
                  {item.id === 'todo' && openTasksCount > 0 && (
                    <span
                      className={`px-2 py-0.5 text-[11px] font-mono font-bold rounded-lg shrink-0 ${
                        active
                          ? 'bg-white/25 text-white'
                          : 'bg-sky-100 text-sky-700 dark:bg-sky-950/70 dark:text-sky-300'
                      }`}
                    >
                      {openTasksCount}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
          {/* Aesthetic Color Theme Switcher */}
          <div className="px-1 space-y-1.5">
            <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
              <Palette className="w-3.5 h-3.5" />
              <span>{t(language, 'Theme', 'থিম')}</span>
            </p>
            <div className="grid grid-cols-4 gap-1.5">
              {THEME_OPTIONS.map((opt) => {
                const selected = store.extras.themePreset === opt.id;
                return (
                  <button
                    key={opt.id}
                    onClick={() => store.setThemePreset(opt.id)}
                    title={language === 'bn' ? opt.bn : opt.en}
                    aria-label={language === 'bn' ? opt.bn : opt.en}
                    className={`h-7 rounded-lg bg-gradient-to-r ${opt.swatch} transition-transform cursor-pointer ${
                      selected
                        ? 'ring-2 ring-slate-900 dark:ring-white ring-offset-2 dark:ring-offset-slate-900 scale-105'
                        : 'opacity-70 hover:opacity-100'
                    }`}
                  />
                );
              })}
            </div>
          </div>

          {store.user ? (
            <div className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/60">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-blue-600 to-indigo-600 text-white text-xs font-bold flex items-center justify-center shrink-0">
                  {(store.user.displayName || 'S').charAt(0).toUpperCase()}
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                    {store.user.displayName || 'Student'}
                  </p>
                </div>
              </div>
              <button
                onClick={() => signOutPrimaryAccount()}
                className="p-2 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer shrink-0"
                title={t(language, 'Sign out', 'সাইন আউট')}
                aria-label={t(language, 'Sign out', 'সাইন আউট')}
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <button onClick={handleSignIn} className="btn-primary w-full !py-2.5 !text-xs">
              <LogIn className="w-3.5 h-3.5" />
              <span>{t(language, 'Sign in for Sync', 'সাইন ইন')}</span>
            </button>
          )}
        </div>
      </aside>

      {/* Main Content Shell */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        {/* Clean Compact Top Bar */}
        <header className="sticky top-0 z-30 h-14 bg-white/90 dark:bg-slate-900/90 backdrop-blur-md border-b border-slate-200/90 dark:border-slate-800 px-4 lg:px-8 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="lg:hidden w-8 h-8 rounded-lg bg-gradient-to-br from-blue-600 to-indigo-600 p-1 flex items-center justify-center shrink-0 shadow-sm">
              <img src="/icon.svg" alt="" className="w-full h-full rounded" />
            </div>
            <span className="lg:hidden text-base font-extrabold font-display bg-gradient-to-r from-blue-700 to-indigo-600 dark:from-blue-400 dark:to-indigo-300 bg-clip-text text-transparent whitespace-nowrap shrink-0">
              ScholarFlow
            </span>
            <div className="hidden lg:flex items-center gap-2.5 min-w-0">
              <span
                className={`w-7 h-7 rounded-lg bg-gradient-to-r ${activeNav.activeGradient} text-white flex items-center justify-center shadow-sm shrink-0`}
              >
                <ActiveIcon className="w-3.5 h-3.5" />
              </span>
              <span className="text-sm font-bold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                {activeNavText.label}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallButton language={language} />

            {/* Header Calculator & Scratchpad Icon Button */}
            <button
              onClick={() => setToolsOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl px-2.5 py-2 text-xs font-bold border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:border-indigo-400 transition-colors cursor-pointer min-h-[38px] whitespace-nowrap shrink-0"
              title={t(language, 'Calculator & Scratchpad', 'ক্যালকুলেটর ও রাফ নোট')}
              aria-label={t(language, 'Calculator & Scratchpad', 'ক্যালকুলেটর ও রাফ নোট')}
            >
              <Calculator className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
              <span className="hidden sm:inline">{t(language, 'Tools', 'টুলস')}</span>
            </button>

            {/* Bilingual Toggle: EN | বাংলা */}
            <button
              onClick={() => store.setLanguage(language === 'en' ? 'bn' : 'en')}
              className="inline-flex items-center gap-1.5 rounded-xl px-2.5 py-2 text-xs font-bold border border-emerald-200 dark:border-emerald-800 bg-emerald-50/80 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-950/70 transition-colors cursor-pointer min-h-[38px] whitespace-nowrap shrink-0"
              aria-label="Switch language between English and Bangla"
            >
              <Languages className="w-3.5 h-3.5" />
              <span>{language === 'en' ? 'বাংলা' : 'EN'}</span>
            </button>

            {/* Mobile Theme Cycler */}
            <button
              onClick={handleCycleTheme}
              className="lg:hidden inline-flex items-center justify-center rounded-xl p-2 border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 min-h-[38px] min-w-[38px] cursor-pointer"
              aria-label={t(language, 'Switch color palette', 'থিম বদলান')}
              title={language === 'bn' ? activeTheme.bn : activeTheme.en}
            >
              <span className={`w-4 h-4 rounded-full bg-gradient-to-r ${activeTheme.swatch}`} />
            </button>

            <button
              onClick={() => setDarkMode((d) => !d)}
              className={`inline-flex items-center justify-center rounded-xl p-2 border transition-all cursor-pointer min-h-[38px] min-w-[38px] ${
                darkMode
                  ? 'bg-amber-500/15 border-amber-400/50 text-amber-300'
                  : 'bg-indigo-50 border-indigo-200 text-indigo-700'
              }`}
              aria-label="Toggle dark mode"
              title={darkMode ? t(language, 'Light mode', 'লাইট মোড') : t(language, 'Dark mode', 'ডার্ক মোড')}
            >
              {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            {!store.user && (
              <button
                onClick={handleSignIn}
                className="lg:hidden btn-primary !px-3 !py-2 !text-xs min-h-[38px]"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>{t(language, 'Sign In', 'সাইন ইন')}</span>
              </button>
            )}
          </div>
        </header>

        {authError && (
          <div className="mx-4 lg:mx-8 mt-4 rounded-xl border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 px-4 py-2.5 text-xs font-medium text-rose-700 dark:text-rose-300">
            {authError}
          </div>
        )}

        {/* Main Viewport */}
        <main className="flex-1 w-full max-w-6xl mx-auto px-4 lg:px-8 py-6 pb-24 lg:pb-12">
          <motion.div
            key={activeTab}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
          >
            {activeTab === 'today' && (
              <TodayView
                language={language}
                profile={store.profile}
                tasks={store.tasks}
                habits={store.habits}
                focusLogs={store.focusLogs}
                urgesResisted={store.extras.urgesResisted}
                timetableSlots={store.extras.timetableSlots}
                taskMeta={store.extras.taskMeta}
                onNavigate={handleNavigate}
                onStartFocusForTask={handleStartFocusForTask}
                onQuickAddTask={handleQuickAddTodayTask}
                onToggleTaskStatus={(task) =>
                  store.updateTask(task.id, {
                    status: task.status === 'completed' ? 'todo' : 'completed',
                  })
                }
                onToggleTaskStar={(taskId) =>
                  store.setTaskMeta(taskId, {
                    starred: !(store.extras.taskMeta[taskId]?.starred ?? false),
                  })
                }
                onToggleHabitToday={(habitId) => store.toggleHabitDate(habitId, todayKey)}
                onLoadStarter={store.loadStarterSemester}
              />
            )}

            {activeTab === 'todo' && (
              <TodoView
                language={language}
                tasks={store.tasks}
                taskMeta={store.extras.taskMeta}
                dailyFocusGoalMinutes={store.profile.dailyFocusGoalMinutes}
                calendarEvents={calendarEvents}
                calendarConnected={!!calendarToken}
                onConnectCalendar={handleConnectCalendar}
                onSyncCalendarEvents={handleRefreshCalendar}
                onPushTaskToCalendar={handlePushTaskToCalendar}
                onAddTask={store.addTask}
                onUpdateTask={store.updateTask}
                onDeleteTask={store.deleteTask}
                onSetTaskMeta={store.setTaskMeta}
                onStartFocusForTask={handleStartFocusForTask}
              />
            )}

            {activeTab === 'focus' && (
              <FocusView
                language={language}
                profile={store.profile}
                focusLogs={store.focusLogs}
                urgesResisted={store.extras.urgesResisted}
                sleepCutoff={store.extras.sleepCutoff}
                connectionKeptDates={store.extras.connectionKeptDates}
                focusedTaskTitle={focusedTaskTitle}
                onClearFocusedTask={() => setFocusedTaskTitle(null)}
                onUpdateProfile={store.updateProfile}
                onLogFocusSession={store.logFocusSession}
                onLogUrgeResisted={store.logUrgeResisted}
                onToggleConnectionKeptToday={store.toggleConnectionKeptToday}
                onUpdateSleepCutoff={store.setSleepCutoff}
                onSetGroupStatus={store.activeGroup ? store.updateMyGroupStatus : undefined}
              />
            )}

            {activeTab === 'lab' && (
              <StudyLabView
                language={language}
                notes={store.notes}
                onSaveNote={store.addOrUpdateNote}
                onDeleteNote={store.deleteNote}
              />
            )}

            {activeTab === 'hub' && (
              <CampusHubView
                language={language}
                activeSection={hubSection}
                onSelectSection={setHubSection}
                timetableSlots={store.extras.timetableSlots}
                courseAttendance={store.extras.courseAttendance}
                onAddTimetableSlot={store.addTimetableSlot}
                onDeleteTimetableSlot={store.deleteTimetableSlot}
                onAddCourseAttendance={store.addCourseAttendance}
                onMarkClassAttendance={store.markClassAttendance}
                onUpdateCourseGrade={store.updateCourseGrade}
                onDeleteCourseAttendance={store.deleteCourseAttendance}
                user={store.user}
                memberships={store.memberships}
                activeGroup={store.activeGroup}
                groupMembers={store.groupMembers}
                groupNudges={store.groupNudges}
                onSignIn={handleSignIn}
                onSelectGroup={store.setActiveGroupId}
                onCreateGroup={store.createStudyGroup}
                onJoinGroup={store.joinStudyGroup}
                onUpdateGroupTimer={store.updateGroupTimer}
                onUpdateMyStatus={store.updateMyGroupStatus}
                onSendNudge={store.sendAccountabilityNudge}
                onAcknowledgeNudge={store.acknowledgeNudge}
                tasks={store.tasks}
                habits={store.habits}
                focusLogs={store.focusLogs}
                urgesResisted={store.extras.urgesResisted}
                connectionKeptDates={store.extras.connectionKeptDates}
                onAddHabit={store.addHabit}
                onToggleHabitDate={store.toggleHabitDate}
                onDeleteHabit={store.deleteHabit}
              />
            )}
          </motion.div>
        </main>
      </div>

      {/* Mobile Fixed 5-Tab Bottom Bar */}
      <nav
        aria-label="Mobile navigation"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 grid grid-cols-5 h-16 pb-safe shadow-[0_-4px_20px_rgba(15,23,42,0.08)]"
      >
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          const meta = NAV_META[item.id][language];
          return (
            <button
              key={item.id}
              onClick={() => handleNavigate(item.id)}
              className={`flex flex-col items-center justify-center min-h-[48px] px-1 active:scale-95 transition-all cursor-pointer ${
                active
                  ? `${item.mobileActiveText} font-bold`
                  : 'text-slate-500 dark:text-slate-400 font-medium'
              }`}
            >
              <span
                className={`p-1.5 rounded-xl transition-colors ${
                  active ? item.mobileActiveBg : ''
                }`}
              >
                <Icon className="w-4 h-4" />
              </span>
              <span className="text-[10px] mt-0.5 truncate max-w-full">{meta.short}</span>
            </button>
          );
        })}
      </nav>

      <QuickToolsDrawer
        language={language}
        open={toolsOpen}
        onClose={() => setToolsOpen(false)}
        scratchpadText={store.extras.scratchpadText}
        onChangeScratchpad={store.setScratchpadText}
      />

      <OfflineIndicator language={language} />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <ScholarFlowApp />
    </ErrorBoundary>
  );
}
