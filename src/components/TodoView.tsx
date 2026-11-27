import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Calendar,
  CalendarPlus,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Circle,
  Download,
  Edit3,
  Flag,
  ListChecks,
  Loader2,
  Play,
  Plus,
  RefreshCw,
  Repeat,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Sparkles,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { EmptyDeskIllustration } from './Illustrations';
import { downloadTasksAsICS } from '../lib/calendarApi';
import { t } from '../lib/i18n';
import { parseSyllabusSmart, rebalanceScheduleSmart } from '../lib/smartEngine';
import type {
  AcademicTask,
  AIRebalanceRecommendation,
  AppLanguage,
  CalendarEventItem,
  GoalHorizon,
  TaskMeta,
  TaskPriority,
  TaskRecurrence,
} from '../types';

interface TodoViewProps {
  language: AppLanguage;
  tasks: AcademicTask[];
  taskMeta: Record<string, TaskMeta>;
  dailyFocusGoalMinutes: number;
  calendarEvents: CalendarEventItem[];
  calendarConnected: boolean;
  onConnectCalendar: () => void;
  onSyncCalendarEvents: () => void;
  onPushTaskToCalendar: (task: AcademicTask) => Promise<void>;
  onAddTask: (
    task: Omit<AcademicTask, 'id' | 'uid' | 'createdAt' | 'updatedAt'>
  ) => Promise<AcademicTask>;
  onUpdateTask: (taskId: string, patch: Partial<AcademicTask>) => Promise<void>;
  onDeleteTask: (taskId: string) => Promise<void>;
  onSetTaskMeta: (taskId: string, patch: Partial<TaskMeta>) => void;
  onStartFocusForTask: (taskTitle: string) => void;
}

type SmartFilter = 'all' | 'starred' | 'overdue' | 'today' | 'upcoming' | 'done';

interface UndoToastState {
  label: string;
  undo: () => Promise<void>;
}

function addDays(dateStr: string, days: number): string {
  const base = new Date(`${dateStr}T00:00:00Z`);
  base.setUTCDate(base.getUTCDate() + days);
  return base.toISOString().slice(0, 10);
}

export const TodoView: React.FC<TodoViewProps> = ({
  language,
  tasks,
  taskMeta,
  dailyFocusGoalMinutes,
  calendarConnected,
  onConnectCalendar,
  onSyncCalendarEvents,
  onPushTaskToCalendar,
  onAddTask,
  onUpdateTask,
  onDeleteTask,
  onSetTaskMeta,
  onStartFocusForTask,
}) => {
  const todayKey = new Date().toISOString().slice(0, 10);
  const tomorrowKey = addDays(todayKey, 1);

  const [filter, setFilter] = useState<SmartFilter>('all');
  const [search, setSearch] = useState('');

  // Fast 1-line Quick Add state
  const [title, setTitle] = useState('');
  const [courseCode, setCourseCode] = useState('');
  const [dueDate, setDueDate] = useState(todayKey);
  const [priority, setPriority] = useState<TaskPriority>('medium');
  const [recurrence, setRecurrence] = useState<TaskRecurrence>('none');
  const [showAdvancedAdd, setShowAdvancedAdd] = useState(false);
  const [weightagePercent, setWeightagePercent] = useState(10);
  const [goalHorizon, setGoalHorizon] = useState<GoalHorizon>('daily');

  // Expanded subtasks & inline add step
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [subtaskDrafts, setSubtaskDrafts] = useState<Record<string, string>>({});
  const [showCompleted, setShowCompleted] = useState(false);

  // Modals & AI
  const [editingTask, setEditingTask] = useState<AcademicTask | null>(null);
  const [showAIModal, setShowAIModal] = useState(false);
  const [syllabusText, setSyllabusText] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState('');
  const [rebalanceRecs, setRebalanceRecs] = useState<AIRebalanceRecommendation[]>([]);
  const [pushingId, setPushingId] = useState<string | null>(null);

  // Undo Toast
  const [undoToast, setUndoToast] = useState<UndoToastState | null>(null);

  useEffect(() => {
    if (!undoToast) return;
    const id = window.setTimeout(() => setUndoToast(null), 4500);
    return () => window.clearTimeout(id);
  }, [undoToast]);

  const getMeta = (taskId: string): TaskMeta =>
    taskMeta[taskId] ?? { priority: 'medium', starred: false, recurrence: 'none' };

  const handleCreateTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const created = await onAddTask({
      title: title.trim(),
      courseCode: courseCode.trim().toUpperCase() || 'GEN',
      dueDate,
      weightagePercent: Number(weightagePercent) || 0,
      goalHorizon,
      parentGoalId: '',
      status: 'todo',
      subtasks: [],
    });
    onSetTaskMeta(created.id, { priority, starred: priority === 'high', recurrence });
    setTitle('');
    setCourseCode('');
  };

  const handleToggleComplete = async (task: AcademicTask) => {
    const meta = getMeta(task.id);
    if (task.status !== 'completed' && meta.recurrence !== 'none') {
      const prevDate = task.dueDate;
      const prevSubs = task.subtasks;
      const nextDate = addDays(
        task.dueDate >= todayKey ? task.dueDate : todayKey,
        meta.recurrence === 'daily' ? 1 : 7
      );
      await onUpdateTask(task.id, {
        dueDate: nextDate,
        status: 'todo',
        subtasks: task.subtasks.map((s) => ({ ...s, done: false })),
      });
      setUndoToast({
        label: t(
          language,
          `Done! Next repeat: ${nextDate}`,
          `সম্পন্ন! পরবর্তী তারিখ: ${nextDate}`
        ),
        undo: async () => {
          await onUpdateTask(task.id, { dueDate: prevDate, subtasks: prevSubs, status: 'todo' });
        },
      });
      return;
    }

    const prevStatus = task.status;
    const nextStatus = task.status === 'completed' ? 'todo' : 'completed';
    await onUpdateTask(task.id, { status: nextStatus });
    if (nextStatus === 'completed') {
      setUndoToast({
        label: t(language, 'Task completed', 'কাজ সম্পন্ন হয়েছে'),
        undo: async () => {
          await onUpdateTask(task.id, { status: prevStatus });
        },
      });
    }
  };

  const handleDeleteWithUndo = async (task: AcademicTask) => {
    const meta = getMeta(task.id);
    await onDeleteTask(task.id);
    setUndoToast({
      label: t(language, 'Task removed', 'কাজ মুছে ফেলা হয়েছে'),
      undo: async () => {
        const restored = await onAddTask({
          title: task.title,
          courseCode: task.courseCode,
          dueDate: task.dueDate,
          weightagePercent: task.weightagePercent,
          goalHorizon: task.goalHorizon,
          parentGoalId: task.parentGoalId,
          status: task.status,
          subtasks: task.subtasks,
        });
        onSetTaskMeta(restored.id, meta);
      },
    });
  };

  const handleAddSubtask = async (task: AcademicTask) => {
    const text = (subtaskDrafts[task.id] || '').trim();
    if (!text) return;
    const next = [...task.subtasks, { id: `sub_${Date.now()}`, title: text, done: false }];
    await onUpdateTask(task.id, { subtasks: next });
    setSubtaskDrafts((prev) => ({ ...prev, [task.id]: '' }));
  };

  const handleToggleSubtask = async (task: AcademicTask, subId: string) => {
    const next = task.subtasks.map((s) => (s.id === subId ? { ...s, done: !s.done } : s));
    await onUpdateTask(task.id, { subtasks: next });
  };

  const handleSaveEditTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingTask || !editingTask.title.trim()) return;
    await onUpdateTask(editingTask.id, {
      title: editingTask.title,
      courseCode: editingTask.courseCode,
      dueDate: editingTask.dueDate,
      weightagePercent: Number(editingTask.weightagePercent) || 0,
      goalHorizon: editingTask.goalHorizon,
    });
    setEditingTask(null);
  };

  const handleParseSyllabus = async () => {
    setAiError('');
    if (syllabusText.trim().length < 4) {
      setAiError(
        t(
          language,
          'Please paste at least a short syllabus or task description.',
          'দয়া করে কমপক্ষে একটি কোর্স বা কাজের বিবরণ লিখুন।'
        )
      );
      return;
    }
    setAiLoading(true);
    try {
      let parsed: Array<{
        title: string;
        courseCode: string;
        dueDate: string;
        weightagePercent: number;
        goalHorizon: string;
        subtasks: string[];
      }> = [];

      try {
        const res = await fetch('/api/ai/syllabus-parse', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ rawText: syllabusText, currentDate: todayKey, language }),
        });
        const data = await res.json();
        if (res.ok && Array.isArray(data.tasks) && data.tasks.length > 0) {
          parsed = data.tasks;
        } else {
          parsed = parseSyllabusSmart(syllabusText, todayKey, language);
        }
      } catch {
        parsed = parseSyllabusSmart(syllabusText, todayKey, language);
      }

      for (const item of parsed) {
        const horizon: GoalHorizon =
          item.goalHorizon === 'monthly' || item.goalHorizon === 'weekly'
            ? item.goalHorizon
            : 'daily';
        await onAddTask({
          title: item.title,
          courseCode: item.courseCode || 'COURSE',
          dueDate: item.dueDate || todayKey,
          weightagePercent: Number(item.weightagePercent) || 10,
          goalHorizon: horizon,
          parentGoalId: '',
          status: 'todo',
          subtasks: (item.subtasks || []).slice(0, 8).map((s, idx) => ({
            id: `sub_${Date.now()}_${idx}`,
            title: s,
            done: false,
          })),
        });
      }
      setSyllabusText('');
      setShowAIModal(false);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Unable to parse syllabus.');
    } finally {
      setAiLoading(false);
    }
  };

  const handleAutoRebalance = async () => {
    setAiError('');
    setAiLoading(true);
    try {
      let recs: AIRebalanceRecommendation[] = [];
      try {
        const res = await fetch('/api/ai/rebalance', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            tasks,
            dailyFocusGoalMinutes,
            currentDate: todayKey,
            language,
          }),
        });
        const data = await res.json();
        if (res.ok && Array.isArray(data.recommendations)) {
          recs = data.recommendations;
        } else {
          recs = rebalanceScheduleSmart(tasks, dailyFocusGoalMinutes, todayKey, language);
        }
      } catch {
        recs = rebalanceScheduleSmart(tasks, dailyFocusGoalMinutes, todayKey, language);
      }
      setRebalanceRecs(recs);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Unable to rebalance schedule.');
    } finally {
      setAiLoading(false);
    }
  };

  const applyRebalance = async () => {
    for (const rec of rebalanceRecs) {
      if (tasks.some((x) => x.id === rec.taskId) && /^\d{4}-\d{2}-\d{2}$/.test(rec.suggestedDate)) {
        await onUpdateTask(rec.taskId, { dueDate: rec.suggestedDate });
      }
    }
    setRebalanceRecs([]);
  };

  const filteredTasks = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tasks
      .filter((tItem) => {
        if (q && !tItem.title.toLowerCase().includes(q) && !tItem.courseCode.toLowerCase().includes(q)) {
          return false;
        }
        const meta = getMeta(tItem.id);
        if (filter === 'starred') return meta.starred && tItem.status !== 'completed';
        if (filter === 'overdue') return tItem.status !== 'completed' && tItem.dueDate < todayKey;
        if (filter === 'today') return tItem.status !== 'completed' && tItem.dueDate === todayKey;
        if (filter === 'upcoming') return tItem.status !== 'completed' && tItem.dueDate > todayKey;
        if (filter === 'done') return tItem.status === 'completed';
        return true;
      })
      .sort((a, b) => {
        const starA = getMeta(a.id).starred ? 1 : 0;
        const starB = getMeta(b.id).starred ? 1 : 0;
        if (starA !== starB) return starB - starA;
        if (a.dueDate !== b.dueDate) return a.dueDate.localeCompare(b.dueDate);
        const prioVal = (id: string) =>
          getMeta(id).priority === 'high' ? 3 : getMeta(id).priority === 'medium' ? 2 : 1;
        return prioVal(b.id) - prioVal(a.id);
      });
  }, [tasks, taskMeta, filter, search, todayKey]);

  const overdueList = filteredTasks.filter((x) => x.status !== 'completed' && x.dueDate < todayKey);
  const todayList = filteredTasks.filter((x) => x.status !== 'completed' && x.dueDate === todayKey);
  const upcomingList = filteredTasks.filter((x) => x.status !== 'completed' && x.dueDate > todayKey);
  const doneList = filteredTasks.filter((x) => x.status === 'completed');

  const renderTaskRow = (task: AcademicTask) => {
    const meta = getMeta(task.id);
    const expanded = Boolean(expandedIds[task.id]);
    const doneSub = task.subtasks.filter((s) => s.done).length;
    const isCompleted = task.status === 'completed';
    const isOverdue = !isCompleted && task.dueDate < todayKey;

    return (
      <div key={task.id} className="py-3 first:pt-1 last:pb-1 space-y-2">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-start gap-2.5 flex-1 min-w-0">
            <button
              onClick={() => handleToggleComplete(task)}
              className="mt-0.5 p-1 rounded-lg cursor-pointer min-h-[36px] min-w-[36px] flex items-center justify-center shrink-0"
              aria-label={t(language, 'Toggle complete', 'সম্পন্ন করুন')}
            >
              {isCompleted ? (
                <CheckCircle2 className="w-5 h-5 text-emerald-500" />
              ) : (
                <Circle className="w-5 h-5 text-slate-400 hover:text-indigo-600 transition-colors" />
              )}
            </button>

            <div className="min-w-0 flex-1 space-y-1 pt-1">
              <div className="flex items-center gap-2">
                <button
                  onClick={() => {
                    const nextPrio: TaskPriority =
                      meta.priority === 'high'
                        ? 'medium'
                        : meta.priority === 'medium'
                        ? 'low'
                        : 'high';
                    onSetTaskMeta(task.id, { priority: nextPrio });
                  }}
                  title={t(language, 'Cycle priority', 'প্রাইওরিটি বদলান')}
                  className="cursor-pointer shrink-0"
                >
                  <Flag
                    className={`w-3.5 h-3.5 ${
                      meta.priority === 'high'
                        ? 'text-rose-500 fill-rose-500'
                        : meta.priority === 'medium'
                        ? 'text-amber-500'
                        : 'text-slate-400'
                    }`}
                  />
                </button>
                <p
                  className={`text-sm font-bold truncate ${
                    isCompleted
                      ? 'line-through text-slate-400 dark:text-slate-500'
                      : 'text-slate-900 dark:text-slate-100'
                  }`}
                >
                  {task.title}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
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
                {meta.recurrence !== 'none' && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-semibold">
                      <Repeat className="w-3 h-3" />
                      {meta.recurrence === 'daily'
                        ? t(language, 'Daily', 'দৈনিক')
                        : t(language, 'Weekly', 'সাপ্তাহিক')}
                    </span>
                  </>
                )}
                {task.weightagePercent > 0 && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">{task.weightagePercent}%</span>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* Crisp Icon Actions */}
          <div className="flex items-center gap-0.5 shrink-0">
            <button
              onClick={() => onSetTaskMeta(task.id, { starred: !meta.starred })}
              className="p-2 rounded-lg hover:bg-amber-50 dark:hover:bg-amber-950/40 cursor-pointer min-h-[38px] min-w-[38px] flex items-center justify-center"
              aria-label={t(language, 'Star task', 'গুরুত্বপূর্ণ')}
            >
              <Star
                className={`w-4 h-4 ${
                  meta.starred ? 'text-amber-500 fill-amber-500' : 'text-slate-300 dark:text-slate-600'
                }`}
              />
            </button>

            {!isCompleted && (
              <button
                onClick={() => onStartFocusForTask(task.title)}
                className="p-2 rounded-lg text-violet-600 dark:text-violet-300 hover:bg-violet-50 dark:hover:bg-violet-950/50 cursor-pointer min-h-[38px] min-w-[38px] flex items-center justify-center"
                title={t(language, 'Start Focus timer', 'ফোকাস শুরু')}
                aria-label={t(language, 'Start Focus timer', 'ফোকাস শুরু')}
              >
                <Play className="w-4 h-4 fill-current" />
              </button>
            )}

            <button
              onClick={() => setExpandedIds((prev) => ({ ...prev, [task.id]: !expanded }))}
              className={`inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-xs font-mono font-bold cursor-pointer min-h-[38px] ${
                expanded
                  ? 'bg-sky-50 text-sky-600 dark:bg-sky-950/60 dark:text-sky-300'
                  : 'text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
              title={t(language, 'Subtasks', 'ধাপসমূহ')}
            >
              <ListChecks className="w-3.5 h-3.5" />
              {task.subtasks.length > 0 && (
                <span className="tabular-nums">
                  {doneSub}/{task.subtasks.length}
                </span>
              )}
            </button>

            <button
              onClick={() => setEditingTask(task)}
              className="p-2 rounded-lg text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 cursor-pointer min-h-[38px] min-w-[38px] flex items-center justify-center"
              aria-label={t(language, 'Edit task', 'সম্পাদনা')}
            >
              <Edit3 className="w-3.5 h-3.5" />
            </button>

            <button
              onClick={async () => {
                setPushingId(task.id);
                try {
                  await onPushTaskToCalendar(task);
                } finally {
                  setPushingId(null);
                }
              }}
              disabled={pushingId === task.id}
              className="hidden sm:flex p-2 rounded-lg text-slate-400 hover:text-sky-600 hover:bg-sky-50 dark:hover:bg-sky-950/40 cursor-pointer min-h-[38px] min-w-[38px] items-center justify-center"
              title={t(language, 'Sync to Google Calendar', 'ক্যালেন্ডারে পাঠান')}
              aria-label={t(language, 'Sync to Google Calendar', 'ক্যালেন্ডারে পাঠান')}
            >
              {pushingId === task.id ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <CalendarPlus className="w-3.5 h-3.5" />
              )}
            </button>

            <button
              onClick={() => handleDeleteWithUndo(task)}
              className="p-2 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer min-h-[38px] min-w-[38px] flex items-center justify-center"
              aria-label={t(language, 'Delete task', 'মুছুন')}
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Inline Subtasks */}
        {expanded && (
          <div className="pl-11 pr-2 pt-1 space-y-2">
            {task.subtasks.map((sub) => (
              <button
                key={sub.id}
                onClick={() => handleToggleSubtask(task, sub.id)}
                className="w-full flex items-center gap-2 text-left text-xs py-1 cursor-pointer text-slate-700 dark:text-slate-300"
              >
                {sub.done ? (
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                ) : (
                  <Circle className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                )}
                <span className={sub.done ? 'line-through text-slate-400' : ''}>{sub.title}</span>
              </button>
            ))}
            <div className="flex gap-2 pt-1">
              <input
                type="text"
                value={subtaskDrafts[task.id] || ''}
                onChange={(e) =>
                  setSubtaskDrafts((prev) => ({ ...prev, [task.id]: e.target.value }))
                }
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddSubtask(task);
                  }
                }}
                placeholder={t(language, 'Add a subtask step...', 'ছোট ধাপ যোগ করুন...')}
                className="flex-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100 focus:border-sky-500 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => handleAddSubtask(task)}
                className="px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-slate-800 text-white text-xs font-bold cursor-pointer"
              >
                +
              </button>
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-5">
      {/* Compact Icon-Led Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 dark:text-slate-50">
            {t(language, 'To-Do & Deadlines', 'টু-ডু ও ডেডলাইন')}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button onClick={() => setShowAIModal(true)} className="btn-violet !px-3.5 !py-2 !text-xs">
            <Sparkles className="w-3.5 h-3.5" />
            <span>{t(language, 'AI Syllabus', 'এআই সিলেবাস')}</span>
          </button>
          <button
            onClick={handleAutoRebalance}
            disabled={aiLoading || tasks.filter((x) => x.status !== 'completed').length === 0}
            className="btn-secondary !px-3 !py-2 !text-xs"
            title={t(language, 'Auto-Rebalance Week', 'সপ্তাহ রিব্যালান্স')}
          >
            {aiLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
            <span className="hidden sm:inline">{t(language, 'Rebalance', 'রিব্যালান্স')}</span>
          </button>
          <button
            onClick={() => downloadTasksAsICS(tasks)}
            disabled={tasks.length === 0}
            className="btn-secondary !px-3 !py-2 !text-xs"
            title={t(language, 'Export .ICS', '.ICS ডাউনলোড')}
          >
            <Download className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">.ICS</span>
          </button>
          <button
            onClick={calendarConnected ? onSyncCalendarEvents : onConnectCalendar}
            className="btn-secondary !px-3 !py-2 !text-xs"
            title={t(language, 'Google Calendar', 'গুগল ক্যালেন্ডার')}
          >
            <Calendar className="w-3.5 h-3.5 text-amber-500" />
            <span className="hidden sm:inline">
              {calendarConnected ? t(language, 'Synced', 'সিঙ্কড') : t(language, 'Calendar', 'ক্যালেন্ডার')}
            </span>
          </button>
        </div>
      </div>

      {/* Fast 1-Line Quick Add Bar */}
      <form onSubmit={handleCreateTask} className="surface-card p-4 space-y-3">
        <div className="flex flex-wrap sm:flex-nowrap gap-2">
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={t(language, 'What needs to get done?', 'নতুন কী কাজ করবেন?')}
            className="flex-1 min-w-[200px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2.5 text-sm font-medium text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:outline-none"
          />
          <input
            type="text"
            value={courseCode}
            onChange={(e) => setCourseCode(e.target.value)}
            placeholder={t(language, 'Course', 'কোর্স')}
            className="w-24 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2.5 text-xs font-mono text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:outline-none"
          />
          <button type="submit" className="btn-primary !px-5 !py-2.5 !text-xs min-h-[44px]">
            <Plus className="w-4 h-4" />
            <span>{t(language, 'Add Task', 'যোগ করুন')}</span>
          </button>
        </div>

        {/* Icon Quick-Chips Row (No heavy 6-box form!) */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-1.5">
            {/* When chips */}
            <button
              type="button"
              onClick={() => setDueDate(todayKey)}
              className={`px-2.5 py-1.5 rounded-lg font-semibold cursor-pointer transition-colors ${
                dueDate === todayKey
                  ? 'bg-sky-600 text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
              }`}
            >
              {t(language, 'Today', 'আজ')}
            </button>
            <button
              type="button"
              onClick={() => setDueDate(tomorrowKey)}
              className={`px-2.5 py-1.5 rounded-lg font-semibold cursor-pointer transition-colors ${
                dueDate === tomorrowKey
                  ? 'bg-sky-600 text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
              }`}
            >
              {t(language, 'Tomorrow', 'আগামীকাল')}
            </button>
            <input
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2 py-1 text-xs font-mono text-slate-700 dark:text-slate-300"
            />

            {/* Priority Flag */}
            <button
              type="button"
              onClick={() =>
                setPriority((p) => (p === 'high' ? 'medium' : p === 'medium' ? 'low' : 'high'))
              }
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg font-semibold cursor-pointer ${
                priority === 'high'
                  ? 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                  : priority === 'medium'
                  ? 'bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
                  : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
              }`}
            >
              <Flag className="w-3.5 h-3.5" />
              <span>
                {priority === 'high'
                  ? t(language, 'High', 'জরুরি')
                  : priority === 'medium'
                  ? t(language, 'Normal', 'সাধারণ')
                  : t(language, 'Low', 'কম')}
              </span>
            </button>

            {/* Recurrence */}
            <button
              type="button"
              onClick={() =>
                setRecurrence((r) => (r === 'none' ? 'daily' : r === 'daily' ? 'weekly' : 'none'))
              }
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg font-semibold cursor-pointer ${
                recurrence !== 'none'
                  ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                  : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
              }`}
            >
              <Repeat className="w-3.5 h-3.5" />
              <span>
                {recurrence === 'daily'
                  ? t(language, 'Daily', 'প্রতিদিন')
                  : recurrence === 'weekly'
                  ? t(language, 'Weekly', 'সাপ্তাহিক')
                  : t(language, 'Once', 'একবার')}
              </span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => setShowAdvancedAdd((v) => !v)}
            className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-indigo-600 cursor-pointer"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>{t(language, 'Options', 'অপশন')}</span>
          </button>
        </div>

        {showAdvancedAdd && (
          <div className="pt-2 border-t border-slate-100 dark:border-slate-800 grid grid-cols-2 gap-3 text-xs">
            <div>
              <label className="block font-semibold text-slate-600 dark:text-slate-400 mb-1">
                {t(language, 'Grade Weight %', 'নম্বরের গুরুত্ব %')}
              </label>
              <input
                type="number"
                min={0}
                max={100}
                value={weightagePercent}
                onChange={(e) => setWeightagePercent(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5 font-mono"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-600 dark:text-slate-400 mb-1">
                {t(language, 'Goal Horizon', 'লক্ষ্যের ধরন')}
              </label>
              <select
                value={goalHorizon}
                onChange={(e) => setGoalHorizon(e.target.value as GoalHorizon)}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5"
              >
                <option value="daily">{t(language, 'Daily', 'দৈনিক')}</option>
                <option value="weekly">{t(language, 'Weekly', 'সাপ্তাহিক')}</option>
                <option value="monthly">{t(language, 'Monthly', 'মাসিক')}</option>
              </select>
            </div>
          </div>
        )}
      </form>

      {aiError && (
        <div className="rounded-xl border border-rose-300 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 px-4 py-2.5 text-xs font-medium text-rose-700 dark:text-rose-300">
          {aiError}
        </div>
      )}

      {rebalanceRecs.length > 0 && (
        <div className="surface-card p-4 space-y-2 border-violet-300 dark:border-violet-800">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-violet-900 dark:text-violet-200">
              {t(language, 'AI Schedule Suggestions', 'এআই সময়সূচী পরামর্শ')}
            </h2>
            <div className="flex gap-2">
              <button onClick={() => setRebalanceRecs([])} className="btn-secondary !px-3 !py-1 !text-xs">
                {t(language, 'Dismiss', 'বাদ')}
              </button>
              <button onClick={applyRebalance} className="btn-emerald !px-3 !py-1 !text-xs">
                {t(language, 'Apply All', 'সব প্রয়োগ')}
              </button>
            </div>
          </div>
          {rebalanceRecs.map((r) => (
            <div key={r.taskId} className="text-xs flex justify-between gap-2 py-1">
              <span className="text-slate-700 dark:text-slate-300">
                <strong>{tasks.find((x) => x.id === r.taskId)?.title || r.taskId}</strong> — {r.reason}
              </span>
              <span className="font-mono font-bold text-violet-600 dark:text-violet-300 shrink-0">
                {r.suggestedDate}
              </span>
            </div>
          ))}
        </div>
      )}

      {/* Filter Segmented Bar + Search */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl">
          {(
            [
              { id: 'all', en: 'All', bn: 'সব' },
              { id: 'starred', en: '★ Starred', bn: '★ পিন্ড' },
              { id: 'overdue', en: 'Overdue', bn: 'বকেয়া' },
              { id: 'today', en: 'Today', bn: 'আজ' },
              { id: 'upcoming', en: 'Upcoming', bn: 'আসন্ন' },
              { id: 'done', en: 'Done', bn: 'সম্পন্ন' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              onClick={() => setFilter(tab.id)}
              className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                filter === tab.id
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              {t(language, tab.en, tab.bn)}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-56">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t(language, 'Search tasks...', 'খুঁজুন...')}
            className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 pl-8 pr-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:outline-none"
          />
        </div>
      </div>

      {/* Grouped Task Sections */}
      {filteredTasks.length === 0 ? (
        <div className="surface-card p-10 flex flex-col items-center text-center space-y-2">
          <EmptyDeskIllustration className="w-24 h-24" />
          <p className="text-sm font-bold text-slate-700 dark:text-slate-300">
            {t(language, 'No tasks in this view', 'এই তালিকায় কোনো কাজ নেই')}
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {overdueList.length > 0 && (
            <section className="surface-card p-4 sm:p-5 space-y-2">
              <h2 className="text-xs font-extrabold text-rose-600 dark:text-rose-400">
                {t(language, 'Overdue', 'সময় পেরিয়ে গেছে')} ({overdueList.length})
              </h2>
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {overdueList.map(renderTaskRow)}
              </div>
            </section>
          )}

          {todayList.length > 0 && (
            <section className="surface-card p-4 sm:p-5 space-y-2">
              <h2 className="text-xs font-extrabold text-sky-600 dark:text-sky-400">
                {t(language, 'Today', 'আজ')} ({todayList.length})
              </h2>
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {todayList.map(renderTaskRow)}
              </div>
            </section>
          )}

          {upcomingList.length > 0 && (
            <section className="surface-card p-4 sm:p-5 space-y-2">
              <h2 className="text-xs font-extrabold text-slate-600 dark:text-slate-300">
                {t(language, 'Upcoming', 'আসন্ন')} ({upcomingList.length})
              </h2>
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {upcomingList.map(renderTaskRow)}
              </div>
            </section>
          )}

          {doneList.length > 0 && (
            <section className="surface-card p-4 sm:p-5 space-y-2">
              <button
                onClick={() => setShowCompleted((s) => !s)}
                className="w-full flex items-center justify-between text-xs font-extrabold text-emerald-600 dark:text-emerald-400 cursor-pointer"
              >
                <span className="inline-flex items-center gap-1.5">
                  {showCompleted || filter === 'done' ? (
                    <ChevronDown className="w-4 h-4" />
                  ) : (
                    <ChevronRight className="w-4 h-4" />
                  )}
                  {t(language, 'Completed', 'সম্পন্ন')} ({doneList.length})
                </span>
              </button>
              {(showCompleted || filter === 'done') && (
                <div className="divide-y divide-slate-100 dark:divide-slate-800 pt-1">
                  {doneList.map(renderTaskRow)}
                </div>
              )}
            </section>
          )}
        </div>
      )}

      {/* Undo Toast */}
      <AnimatePresence>
        {undoToast && (
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 16 }}
            className="fixed bottom-20 lg:bottom-6 left-1/2 -translate-x-1/2 z-50 bg-slate-900 dark:bg-slate-800 text-white px-4 py-2.5 rounded-xl shadow-xl flex items-center gap-3 text-xs font-semibold border border-slate-700"
          >
            <span>{undoToast.label}</span>
            <button
              onClick={async () => {
                const fn = undoToast.undo;
                setUndoToast(null);
                await fn();
              }}
              className="inline-flex items-center gap-1 text-amber-300 hover:text-amber-200 font-bold cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{t(language, 'Undo', 'ফিরিয়ে আনুন')}</span>
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Edit Task Modal */}
      {editingTask && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <form onSubmit={handleSaveEditTask} className="surface-card max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-slate-900 dark:text-slate-100">
                {t(language, 'Edit Task', 'কাজ সম্পাদনা')}
              </h3>
              <button
                type="button"
                onClick={() => setEditingTask(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <input
              type="text"
              value={editingTask.title}
              onChange={(e) => setEditingTask({ ...editingTask, title: e.target.value })}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm"
            />
            <div className="grid grid-cols-2 gap-3">
              <input
                type="text"
                value={editingTask.courseCode}
                onChange={(e) => setEditingTask({ ...editingTask, courseCode: e.target.value })}
                className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs font-mono"
              />
              <input
                type="date"
                value={editingTask.dueDate}
                onChange={(e) => setEditingTask({ ...editingTask, dueDate: e.target.value })}
                className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs font-mono"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setEditingTask(null)} className="btn-secondary !py-2 !text-xs">
                {t(language, 'Cancel', 'বাতিল')}
              </button>
              <button type="submit" className="btn-primary !py-2 !text-xs">
                {t(language, 'Save', 'সেভ')}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* AI Syllabus Modal */}
      {showAIModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="surface-card max-w-lg w-full p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-slate-900 dark:text-slate-100">
                {t(language, 'AI Syllabus Parser', 'এআই সিলেবাস পার্সার')}
              </h3>
              <button
                onClick={() => setShowAIModal(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <textarea
              rows={5}
              value={syllabusText}
              onChange={(e) => setSyllabusText(e.target.value)}
              placeholder={t(
                language,
                'Paste syllabus deadlines or exam dates...',
                'সিলেবাসের তারিখ বা পরীক্ষার রুটিন পেস্ট করুন...'
              )}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-3 text-sm"
            />
            <div className="flex justify-end gap-2">
              <button onClick={() => setShowAIModal(false)} className="btn-secondary !py-2 !text-xs">
                {t(language, 'Cancel', 'বাতিল')}
              </button>
              <button
                onClick={handleParseSyllabus}
                disabled={aiLoading || syllabusText.trim().length < 10}
                className="btn-violet !py-2 !text-xs"
              >
                {aiLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                <span>{t(language, 'Extract Tasks', 'কাজ তৈরি করুন')}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
