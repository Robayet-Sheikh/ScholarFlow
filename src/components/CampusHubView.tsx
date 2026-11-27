import React, { useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  AlertTriangle,
  ArrowLeft,
  BarChart3,
  Clock,
  GraduationCap,
  Plus,
  Trash2,
  Users,
} from 'lucide-react';
import { GroupsView } from './GroupsView';
import { AnalyticsView } from './AnalyticsView';
import { t } from '../lib/i18n';
import type {
  AcademicTask,
  AccountabilityNudge,
  AppLanguage,
  CourseAttendance,
  FocusLog,
  GroupMember,
  GroupMembership,
  Habit,
  HubSection,
  StudyGroup,
  TimetableSlot,
  UrgeLog,
  WeekdayKey,
} from '../types';

interface CampusHubViewProps {
  language: AppLanguage;
  activeSection: HubSection;
  onSelectSection: (sec: HubSection) => void;
  // Routine & Courses
  timetableSlots: TimetableSlot[];
  courseAttendance: CourseAttendance[];
  onAddTimetableSlot: (slot: Omit<TimetableSlot, 'id'>) => void;
  onDeleteTimetableSlot: (id: string) => void;
  onAddCourseAttendance: (course: Omit<CourseAttendance, 'id'>) => void;
  onMarkClassAttendance: (id: string, present: boolean) => void;
  onUpdateCourseGrade: (id: string, expectedGpa: number) => void;
  onDeleteCourseAttendance: (id: string) => void;
  // Groups
  user: User | null;
  memberships: GroupMembership[];
  activeGroup: StudyGroup | null;
  groupMembers: GroupMember[];
  groupNudges: AccountabilityNudge[];
  onSignIn: () => void;
  onSelectGroup: (groupId: string) => void;
  onCreateGroup: (name: string) => Promise<void>;
  onJoinGroup: (inviteCode: string) => Promise<void>;
  onUpdateGroupTimer: (status: 'idle' | 'running' | 'break', durationMin: number) => Promise<void>;
  onUpdateMyStatus: (status: 'focusing' | 'break' | 'idle', pactEnabled?: boolean) => Promise<void>;
  onSendNudge: (toUid: string, toName: string, message: string, taskTitle?: string) => Promise<void>;
  onAcknowledgeNudge: (nudgeId: string) => Promise<void>;
  // Analytics
  tasks: AcademicTask[];
  habits: Habit[];
  focusLogs: FocusLog[];
  urgesResisted: UrgeLog[];
  connectionKeptDates: string[];
  onAddHabit: (input: Omit<Habit, 'id' | 'uid' | 'completedDates' | 'createdAt' | 'updatedAt'>) => Promise<void>;
  onToggleHabitDate: (habitId: string, dateKey: string) => Promise<void>;
  onDeleteHabit: (habitId: string) => Promise<void>;
}

const WEEKDAYS: WeekdayKey[] = ['Sat', 'Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri'];
const JS_DAY_TO_WEEKDAY: WeekdayKey[] = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export const CampusHubView: React.FC<CampusHubViewProps> = ({
  language,
  activeSection,
  onSelectSection,
  timetableSlots,
  courseAttendance,
  onAddTimetableSlot,
  onDeleteTimetableSlot,
  onAddCourseAttendance,
  onMarkClassAttendance,
  onUpdateCourseGrade,
  onDeleteCourseAttendance,
  user,
  memberships,
  activeGroup,
  groupMembers,
  groupNudges,
  onSignIn,
  onSelectGroup,
  onCreateGroup,
  onJoinGroup,
  onUpdateGroupTimer,
  onUpdateMyStatus,
  onSendNudge,
  onAcknowledgeNudge,
  tasks,
  habits,
  focusLogs,
  urgesResisted,
  connectionKeptDates,
  onAddHabit,
  onToggleHabitDate,
  onDeleteHabit,
}) => {
  // Routine form
  const [slotDay, setSlotDay] = useState<WeekdayKey>('Sun');
  const [slotStart, setSlotStart] = useState('09:30');
  const [slotEnd, setSlotEnd] = useState('11:00');
  const [slotCourse, setSlotCourse] = useState('');
  const [slotRoom, setSlotRoom] = useState('');

  // Course form
  const [newCourseCode, setNewCourseCode] = useState('');
  const [newCourseName, setNewCourseName] = useState('');
  const [newCourseCredits, setNewCourseCredits] = useState(3);
  const [newCourseGpa, setNewCourseGpa] = useState(3.75);

  const todayWeekday = JS_DAY_TO_WEEKDAY[new Date().getDay()];
  const todayClassesCount = timetableSlots.filter((s) => s.day === todayWeekday).length;

  const projectedCgpa = useMemo(() => {
    const totalCredits = courseAttendance.reduce((sum, c) => sum + Math.max(0.5, c.credits), 0);
    if (totalCredits === 0) return '0.00';
    const weighted = courseAttendance.reduce(
      (sum, c) => sum + Math.max(0.5, c.credits) * c.expectedGpa,
      0
    );
    return (weighted / totalCredits).toFixed(2);
  }, [courseAttendance]);

  const weeklyFocusMins = useMemo(() => {
    const cutoff = new Date(Date.now() - 6 * 86400000).toISOString().slice(0, 10);
    return focusLogs
      .filter((l) => l.dateKey >= cutoff && l.completedCleanly)
      .reduce((sum, l) => sum + l.durationMinutes, 0);
  }, [focusLogs]);

  const handleAddSlotSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!slotCourse.trim()) return;
    onAddTimetableSlot({
      day: slotDay,
      startTime: slotStart,
      endTime: slotEnd,
      courseCode: slotCourse.trim().toUpperCase(),
      room: slotRoom.trim() || 'TBA',
    });
    setSlotCourse('');
    setSlotRoom('');
  };

  const handleAddCourseSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCourseCode.trim()) return;
    onAddCourseAttendance({
      courseCode: newCourseCode.trim().toUpperCase(),
      courseName: newCourseName.trim() || newCourseCode.trim().toUpperCase(),
      attended: 0,
      total: 0,
      credits: Number(newCourseCredits) || 3,
      expectedGpa: Number(newCourseGpa) || 3.5,
    });
    setNewCourseCode('');
    setNewCourseName('');
  };

  const HUB_TILES = [
    {
      id: 'routine' as HubSection,
      icon: Clock,
      grad: 'from-sky-500 to-cyan-600',
      title: t(language, 'Class Routine', 'ক্লাস রুটিন'),
      metric: `${todayClassesCount} ${t(language, 'today', 'আজ')}`,
      sub: t(language, 'Sat–Fri timetable', 'সাপ্তাহিক সময়সূচী'),
    },
    {
      id: 'courses' as HubSection,
      icon: GraduationCap,
      grad: 'from-emerald-500 to-teal-600',
      title: t(language, 'Attendance & CGPA', 'উপস্থিতি ও সিজিপিএ'),
      metric: `${projectedCgpa} GPA`,
      sub: t(language, '75% safety tracker', '৭৫% উপস্থিতি হিসাব'),
    },
    {
      id: 'groups' as HubSection,
      icon: Users,
      grad: 'from-rose-500 to-pink-600',
      title: t(language, 'Study Groups', 'স্টাডি গ্রুপ'),
      metric: activeGroup ? activeGroup.name : t(language, 'Join room', 'রুমে যোগ'),
      sub: t(language, 'Synced timer & nudges', 'বন্ধুদের সাথে পড়া'),
    },
    {
      id: 'analytics' as HubSection,
      icon: BarChart3,
      grad: 'from-amber-500 to-orange-500',
      title: t(language, 'Analytics & Habits', 'অ্যানালিটিক্স ও অভ্যাস'),
      metric: `${weeklyFocusMins}m / 7d`,
      sub: t(language, 'Charts & report card', 'চার্ট ও রিপোর্ট কার্ড'),
    },
  ];

  if (activeSection === 'menu') {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 dark:text-slate-50">
            {t(language, 'Campus Hub', 'ক্যাম্পাস হাব')}
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {t(language, 'Pick a tool below', 'নিচ থেকে যেকোনো টুল বেছে নিন')}
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {HUB_TILES.map((tile) => {
            const Icon = tile.icon;
            return (
              <button
                key={tile.id}
                onClick={() => onSelectSection(tile.id)}
                className="surface-card p-6 text-left hover:border-indigo-300 dark:hover:border-indigo-700 hover:-translate-y-0.5 active:scale-[0.99] transition-all cursor-pointer flex items-center gap-4"
              >
                <span
                  className={`w-14 h-14 rounded-2xl bg-gradient-to-br ${tile.grad} text-white flex items-center justify-center shadow-md shrink-0`}
                >
                  <Icon className="w-7 h-7" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-base font-extrabold text-slate-900 dark:text-slate-100 truncate">
                      {tile.title}
                    </h2>
                    <span className="text-xs font-mono font-bold text-indigo-600 dark:text-indigo-400 shrink-0">
                      {tile.metric}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">{tile.sub}</p>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Compact Hub Breadcrumb / Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          onClick={() => onSelectSection('menu')}
          className="btn-secondary !px-3.5 !py-2 !text-xs"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>{t(language, 'All Tools', 'সব টুলস')}</span>
        </button>

        <div className="flex flex-wrap items-center gap-1.5">
          {HUB_TILES.map((tile) => {
            const Icon = tile.icon;
            const active = activeSection === tile.id;
            return (
              <button
                key={tile.id}
                onClick={() => onSelectSection(tile.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? `bg-gradient-to-r ${tile.grad} text-white shadow-sm`
                    : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-800'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tile.title}</span>
              </button>
            );
          })}
        </div>
      </div>

      {activeSection === 'routine' && (
        <div className="space-y-5">
          <form
            onSubmit={handleAddSlotSubmit}
            className="surface-card p-4 grid grid-cols-2 sm:grid-cols-6 gap-2.5 items-end"
          >
            <div>
              <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1">
                {t(language, 'Day', 'বার')}
              </label>
              <select
                value={slotDay}
                onChange={(e) => setSlotDay(e.target.value as WeekdayKey)}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-2 text-xs"
              >
                {WEEKDAYS.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1">
                {t(language, 'Start', 'শুরু')}
              </label>
              <input
                type="time"
                value={slotStart}
                onChange={(e) => setSlotStart(e.target.value)}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2 py-2 text-xs font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1">
                {t(language, 'End', 'শেষ')}
              </label>
              <input
                type="time"
                value={slotEnd}
                onChange={(e) => setSlotEnd(e.target.value)}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2 py-2 text-xs font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1">
                {t(language, 'Course', 'কোর্স')}
              </label>
              <input
                type="text"
                value={slotCourse}
                onChange={(e) => setSlotCourse(e.target.value)}
                placeholder="CSE 310"
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-2 text-xs font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1">
                {t(language, 'Room', 'রুম')}
              </label>
              <input
                type="text"
                value={slotRoom}
                onChange={(e) => setSlotRoom(e.target.value)}
                placeholder="AB4-302"
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-2 text-xs font-mono"
              />
            </div>
            <button type="submit" className="btn-primary !py-2 !text-xs min-h-[38px]">
              <Plus className="w-3.5 h-3.5" />
              <span>{t(language, 'Add', 'যোগ')}</span>
            </button>
          </form>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
            {WEEKDAYS.map((day) => {
              const slots = timetableSlots
                .filter((s) => s.day === day)
                .sort((a, b) => a.startTime.localeCompare(b.startTime));
              return (
                <div key={day} className="surface-card p-4 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-extrabold text-slate-900 dark:text-slate-100">{day}</h3>
                    <span className="text-xs font-mono text-slate-400">{slots.length}</span>
                  </div>
                  {slots.length === 0 ? (
                    <p className="text-xs text-slate-400 py-2">
                      {t(language, 'No classes', 'ক্লাস নেই')}
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {slots.map((slot) => (
                        <div
                          key={slot.id}
                          className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-700 flex items-center justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-mono font-bold text-slate-900 dark:text-slate-100">
                              {slot.courseCode}
                            </p>
                            <p className="text-[11px] font-mono tabular-nums text-slate-500">
                              {slot.startTime}–{slot.endTime} · {slot.room}
                            </p>
                          </div>
                          <button
                            onClick={() => onDeleteTimetableSlot(slot.id)}
                            className="p-1.5 text-slate-400 hover:text-rose-500 cursor-pointer"
                            aria-label="Delete slot"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {activeSection === 'courses' && (
        <div className="space-y-5">
          <div className="surface-card p-4 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <span className="w-10 h-10 rounded-xl bg-emerald-100 dark:bg-emerald-950 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                <GraduationCap className="w-5 h-5" />
              </span>
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {t(language, 'Projected Semester GPA', 'সম্ভাব্য সিজিপিএ')}
                </p>
                <p className="text-2xl font-extrabold font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
                  {projectedCgpa} / 4.00
                </p>
              </div>
            </div>
          </div>

          <form
            onSubmit={handleAddCourseSubmit}
            className="surface-card p-4 grid grid-cols-2 sm:grid-cols-6 gap-2.5 items-end"
          >
            <div>
              <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1">
                {t(language, 'Code', 'কোড')}
              </label>
              <input
                type="text"
                value={newCourseCode}
                onChange={(e) => setNewCourseCode(e.target.value)}
                placeholder="CSE 310"
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-2 text-xs font-mono"
              />
            </div>
            <div className="col-span-1 sm:col-span-2">
              <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1">
                {t(language, 'Course Name', 'কোর্সের নাম')}
              </label>
              <input
                type="text"
                value={newCourseName}
                onChange={(e) => setNewCourseName(e.target.value)}
                placeholder="Operating Systems"
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1">
                {t(language, 'Credits', 'ক্রেডিট')}
              </label>
              <input
                type="number"
                step="0.5"
                min={0.5}
                max={6}
                value={newCourseCredits}
                onChange={(e) => setNewCourseCredits(Number(e.target.value))}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-2 text-xs font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1">
                {t(language, 'Target GPA', 'টার্গেট জিপিএ')}
              </label>
              <input
                type="number"
                step="0.05"
                min={0}
                max={4}
                value={newCourseGpa}
                onChange={(e) => setNewCourseGpa(Number(e.target.value))}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-2 text-xs font-mono"
              />
            </div>
            <button type="submit" className="btn-emerald !py-2 !text-xs min-h-[38px]">
              <Plus className="w-3.5 h-3.5" />
              <span>{t(language, 'Add', 'যোগ')}</span>
            </button>
          </form>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {courseAttendance.map((course) => {
              const pct = course.total > 0 ? Math.round((course.attended / course.total) * 100) : 100;
              const lowWarning = course.total > 0 && pct < 75;
              return (
                <div key={course.id} className="surface-card p-5 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-extrabold text-slate-900 dark:text-slate-100">
                        {course.courseCode} · {course.courseName}
                      </p>
                      <p className="text-xs text-slate-500 font-mono">
                        {course.credits} {t(language, 'credits', 'ক্রেডিট')} · {course.attended}/{course.total}{' '}
                        {t(language, 'classes', 'ক্লাস')}
                      </p>
                    </div>
                    <button
                      onClick={() => onDeleteCourseAttendance(course.id)}
                      className="p-1.5 text-slate-400 hover:text-rose-500 cursor-pointer"
                      aria-label="Delete course"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex justify-between text-xs font-mono font-bold">
                      <span className={lowWarning ? 'text-rose-600' : 'text-emerald-600'}>
                        {pct}% {t(language, 'Attendance', 'উপস্থিতি')}
                      </span>
                      {lowWarning && (
                        <span className="inline-flex items-center gap-1 text-rose-600">
                          <AlertTriangle className="w-3.5 h-3.5" />
                          {t(language, 'Below 75%', '৭৫%-এর কম')}
                        </span>
                      )}
                    </div>
                    <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all ${
                          lowWarning ? 'bg-rose-500' : 'bg-emerald-500'
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <div className="flex gap-2">
                      <button
                        onClick={() => onMarkClassAttendance(course.id, true)}
                        className="btn-emerald !px-3 !py-1.5 !text-xs"
                      >
                        + {t(language, 'Present', 'উপস্থিত')}
                      </button>
                      <button
                        onClick={() => onMarkClassAttendance(course.id, false)}
                        className="btn-rose !px-3 !py-1.5 !text-xs"
                      >
                        + {t(language, 'Missed', 'অনুপস্থিত')}
                      </button>
                    </div>

                    <div className="flex items-center gap-2 text-xs">
                      <span className="font-mono font-bold text-slate-600 dark:text-slate-300">
                        GPA {course.expectedGpa.toFixed(2)}
                      </span>
                      <input
                        type="range"
                        min={0}
                        max={4}
                        step={0.25}
                        value={course.expectedGpa}
                        onChange={(e) => onUpdateCourseGrade(course.id, Number(e.target.value))}
                        className="w-20 accent-indigo-600 cursor-pointer"
                      />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {activeSection === 'groups' && (
        <GroupsView
          language={language}
          user={user}
          memberships={memberships}
          activeGroup={activeGroup}
          groupMembers={groupMembers}
          groupNudges={groupNudges}
          onSignIn={onSignIn}
          onSelectGroup={onSelectGroup}
          onCreateGroup={onCreateGroup}
          onJoinGroup={onJoinGroup}
          onUpdateGroupTimer={onUpdateGroupTimer}
          onUpdateMyStatus={onUpdateMyStatus}
          onSendNudge={onSendNudge}
          onAcknowledgeNudge={onAcknowledgeNudge}
        />
      )}

      {activeSection === 'analytics' && (
        <AnalyticsView
          language={language}
          tasks={tasks}
          habits={habits}
          focusLogs={focusLogs}
          urgesResisted={urgesResisted}
          connectionKeptDates={connectionKeptDates}
          onAddHabit={onAddHabit}
          onToggleHabitDate={onToggleHabitDate}
          onDeleteHabit={onDeleteHabit}
        />
      )}
    </div>
  );
};
