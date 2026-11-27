export type AppTab = 'today' | 'todo' | 'focus' | 'lab' | 'hub';
export type HubSection = 'menu' | 'routine' | 'courses' | 'groups' | 'analytics';

export type AppLanguage = 'en' | 'bn';
export type ThemePreset = 'indigo' | 'emerald' | 'coral' | 'midnight';

export type GoalHorizon = 'daily' | 'weekly' | 'monthly';
export type TaskStatus = 'todo' | 'in_progress' | 'completed';
export type TaskPriority = 'high' | 'medium' | 'low';
export type TaskRecurrence = 'none' | 'daily' | 'weekly';
export type HabitCategory = 'study' | 'health' | 'digital_detox' | 'sleep';
export type FocusMode = 'pomodoro' | 'deep_work';
export type InterruptionReason = 'none' | 'social_media' | 'relationship_chat' | 'fatigue' | 'other';

export interface TaskMeta {
  priority: TaskPriority;
  starred: boolean;
  recurrence: TaskRecurrence;
}

export interface SubtaskItem {
  id: string;
  title: string;
  done: boolean;
}

export interface AcademicTask {
  id: string;
  uid: string;
  title: string;
  courseCode: string;
  dueDate: string; // YYYY-MM-DD
  weightagePercent: number;
  goalHorizon: GoalHorizon;
  parentGoalId: string;
  status: TaskStatus;
  subtasks: SubtaskItem[];
  calendarEventId?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Habit {
  id: string;
  uid: string;
  title: string;
  category: HabitCategory;
  targetPerWeek: number;
  completedDates: string[]; // YYYY-MM-DD
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface FocusLog {
  id: string;
  uid: string;
  durationMinutes: number;
  mode: FocusMode;
  completedCleanly: boolean;
  interruptionReason: InterruptionReason;
  note?: string;
  dateKey: string; // YYYY-MM-DD
  hourOfDay?: number;
  createdAt?: unknown;
}

export interface FlashcardItem {
  id: string;
  front: string;
  back: string;
  mastered: boolean;
  weak?: boolean;
}

export interface StudyNote {
  id: string;
  uid: string;
  title: string;
  courseCode: string;
  content: string;
  flashcards: FlashcardItem[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  dailyFocusGoalMinutes: number;
  earnedLeisureMinutes: number;
  connectionWindowStart: string;
  connectionWindowEnd: string;
  autoReplyTemplate: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CalendarEventItem {
  id: string;
  summary: string;
  start: string;
  end: string;
  location?: string;
  htmlLink?: string;
}

export interface GroupMembership {
  groupId: string;
  uid: string;
  groupName: string;
  inviteCode: string;
  joinedAt?: unknown;
}

export interface StudyGroup {
  id: string;
  name: string;
  inviteCode: string;
  createdBy: string;
  memberUids: string[];
  timerStatus: 'idle' | 'running' | 'break';
  timerDurationMin: number;
  timerStartedAt: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface GroupMember {
  uid: string;
  displayName: string;
  status: 'focusing' | 'break' | 'idle';
  weeklyFocusMinutes: number;
  pactEnabled: boolean;
  lastBreachAt?: string;
  updatedAt?: unknown;
}

export interface AccountabilityNudge {
  id: string;
  groupId: string;
  fromUid: string;
  fromName: string;
  toUid: string;
  toName: string;
  message: string;
  taskTitle?: string;
  acknowledged: boolean;
  createdAt?: unknown;
}

export interface AIRebalanceRecommendation {
  taskId: string;
  suggestedDate: string;
  reason: string;
}

export interface AIWeeklyInsight {
  title: string;
  action: string;
}

export type WeekdayKey = 'Sat' | 'Sun' | 'Mon' | 'Tue' | 'Wed' | 'Thu' | 'Fri';

export interface TimetableSlot {
  id: string;
  day: WeekdayKey;
  startTime: string;
  endTime: string;
  courseCode: string;
  room: string;
}

export interface CourseAttendance {
  id: string;
  courseCode: string;
  courseName: string;
  attended: number;
  total: number;
  credits: number;
  expectedGpa: number; // 0 - 4.00
}

export interface UrgeLog {
  id: string;
  trigger: 'reels_shorts' | 'messaging' | 'gaming' | 'browsing';
  dateKey: string;
  timestamp: number;
}

export interface StudentExtrasState {
  language: AppLanguage;
  themePreset: ThemePreset;
  sleepCutoff: string;
  urgesResisted: UrgeLog[];
  connectionKeptDates: string[];
  timetableSlots: TimetableSlot[];
  courseAttendance: CourseAttendance[];
  scratchpadText: string;
  taskMeta: Record<string, TaskMeta>;
}
