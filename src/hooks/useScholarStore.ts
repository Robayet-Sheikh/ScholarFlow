import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  arrayUnion,
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  auth,
  db,
  handleFirestoreError,
  OperationType,
  testFirestoreConnection,
} from '../lib/firebase';
import type {
  AcademicTask,
  AccountabilityNudge,
  AppLanguage,
  CourseAttendance,
  FocusLog,
  GroupMember,
  GroupMembership,
  Habit,
  StudentExtrasState,
  StudyGroup,
  StudyNote,
  TaskMeta,
  ThemePreset,
  TimetableSlot,
  UrgeLog,
  UserProfile,
} from '../types';

const LOCAL_KEY = 'scholarflow_offline_workspace_v1';
const EXTRAS_KEY_PREFIX = 'scholarflow_extras_v1_';

interface LocalWorkspaceState {
  profile: UserProfile;
  tasks: AcademicTask[];
  habits: Habit[];
  focusLogs: FocusLog[];
  notes: StudyNote[];
}

function getDefaultProfile(uid = 'local-student'): UserProfile {
  return {
    uid,
    displayName: 'Student Workspace',
    email: 'offline@local.device',
    dailyFocusGoalMinutes: 180,
    earnedLeisureMinutes: 0,
    connectionWindowStart: '21:00',
    connectionWindowEnd: '22:00',
    autoReplyTemplate:
      'In a deep study block right now — I will check messages during my scheduled break.',
  };
}

function getDefaultExtras(): StudentExtrasState {
  return {
    language: 'en',
    themePreset: 'indigo',
    sleepCutoff: '23:30',
    urgesResisted: [],
    connectionKeptDates: [],
    timetableSlots: [],
    courseAttendance: [],
    scratchpadText: '',
    taskMeta: {},
  };
}

function loadExtras(uid: string): StudentExtrasState {
  try {
    const raw =
      localStorage.getItem(`${EXTRAS_KEY_PREFIX}${uid}`) ||
      localStorage.getItem(`${EXTRAS_KEY_PREFIX}local-student`);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<StudentExtrasState>;
      return {
        language: parsed.language === 'bn' ? 'bn' : 'en',
        themePreset:
          parsed.themePreset === 'emerald' ||
          parsed.themePreset === 'coral' ||
          parsed.themePreset === 'midnight'
            ? parsed.themePreset
            : 'indigo',
        sleepCutoff: parsed.sleepCutoff || '23:30',
        urgesResisted: Array.isArray(parsed.urgesResisted) ? parsed.urgesResisted : [],
        connectionKeptDates: Array.isArray(parsed.connectionKeptDates)
          ? parsed.connectionKeptDates
          : [],
        timetableSlots: Array.isArray(parsed.timetableSlots) ? parsed.timetableSlots : [],
        courseAttendance: Array.isArray(parsed.courseAttendance) ? parsed.courseAttendance : [],
        scratchpadText: typeof parsed.scratchpadText === 'string' ? parsed.scratchpadText : '',
        taskMeta:
          parsed.taskMeta && typeof parsed.taskMeta === 'object' ? parsed.taskMeta : {},
      };
    }
  } catch {
    // Ignore parse error
  }
  return getDefaultExtras();
}

function loadLocalState(): LocalWorkspaceState {
  try {
    const raw = localStorage.getItem(LOCAL_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<LocalWorkspaceState>;
      return {
        profile: parsed.profile ?? getDefaultProfile(),
        tasks: Array.isArray(parsed.tasks) ? parsed.tasks : [],
        habits: Array.isArray(parsed.habits) ? parsed.habits : [],
        focusLogs: Array.isArray(parsed.focusLogs) ? parsed.focusLogs : [],
        notes: Array.isArray(parsed.notes) ? parsed.notes : [],
      };
    }
  } catch {
    // Ignore corrupt localStorage
  }
  return {
    profile: getDefaultProfile(),
    tasks: [],
    habits: [],
    focusLogs: [],
    notes: [],
  };
}

function makeId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

export function useScholarStore() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);

  const [localState, setLocalState] = useState<LocalWorkspaceState>(() => loadLocalState());
  const [extras, setExtras] = useState<StudentExtrasState>(() => loadExtras('local-student'));

  const [cloudProfile, setCloudProfile] = useState<UserProfile | null>(null);
  const [cloudTasks, setCloudTasks] = useState<AcademicTask[]>([]);
  const [cloudHabits, setCloudHabits] = useState<Habit[]>([]);
  const [cloudFocusLogs, setCloudFocusLogs] = useState<FocusLog[]>([]);
  const [cloudNotes, setCloudNotes] = useState<StudyNote[]>([]);

  const [memberships, setMemberships] = useState<GroupMembership[]>([]);
  const [activeGroupId, setActiveGroupId] = useState<string | null>(null);
  const [activeGroup, setActiveGroup] = useState<StudyGroup | null>(null);
  const [groupMembers, setGroupMembers] = useState<Record<string, GroupMember>>({});
  const [nudgesToMe, setNudgesToMe] = useState<AccountabilityNudge[]>([]);
  const [nudgesFromMe, setNudgesFromMe] = useState<AccountabilityNudge[]>([]);

  useEffect(() => {
    testFirestoreConnection();
    const unsub = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
      setExtras(loadExtras(firebaseUser?.uid ?? 'local-student'));
    });
    return () => unsub();
  }, []);

  // Persist extras locally per user
  useEffect(() => {
    const key = `${EXTRAS_KEY_PREFIX}${user?.uid ?? 'local-student'}`;
    try {
      localStorage.setItem(key, JSON.stringify(extras));
    } catch {
      // Ignore quota errors
    }
  }, [extras, user?.uid]);

  // Persist local workspace whenever not signed in
  useEffect(() => {
    if (!user) {
      try {
        localStorage.setItem(LOCAL_KEY, JSON.stringify(localState));
      } catch {
        // Ignore storage quota issues
      }
    }
  }, [localState, user]);

  // Bootstrap and subscribe to user's private Firestore collections
  useEffect(() => {
    if (!authReady || !user) {
      setCloudProfile(null);
      setCloudTasks([]);
      setCloudHabits([]);
      setCloudFocusLogs([]);
      setCloudNotes([]);
      setMemberships([]);
      setActiveGroupId(null);
      setActiveGroup(null);
      return;
    }

    const uid = user.uid;
    const profileRef = doc(db, 'users', uid);

    getDoc(profileRef)
      .then((snap) => {
        if (!snap.exists()) {
          const initialProfile = {
            uid,
            displayName: (user.displayName || 'Student').slice(0, 100),
            email: (user.email || 'student@example.com').slice(0, 200),
            dailyFocusGoalMinutes: localState.profile.dailyFocusGoalMinutes || 180,
            earnedLeisureMinutes: localState.profile.earnedLeisureMinutes || 0,
            connectionWindowStart: localState.profile.connectionWindowStart || '21:00',
            connectionWindowEnd: localState.profile.connectionWindowEnd || '22:00',
            autoReplyTemplate: (localState.profile.autoReplyTemplate || '').slice(0, 300),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          };
          setDoc(profileRef, initialProfile).catch((err) =>
            handleFirestoreError(err, OperationType.CREATE, `users/${uid}`)
          );
        }
      })
      .catch((err) => handleFirestoreError(err, OperationType.GET, `users/${uid}`));

    const unsubProfile = onSnapshot(
      profileRef,
      (snap) => {
        if (snap.exists()) {
          setCloudProfile(snap.data() as UserProfile);
        }
      },
      (err) => handleFirestoreError(err, OperationType.GET, `users/${uid}`)
    );

    const tasksQ = query(collection(db, `users/${uid}/tasks`), where('uid', '==', uid));
    const unsubTasks = onSnapshot(
      tasksQ,
      (snap) => {
        setCloudTasks(snap.docs.map((d) => d.data() as AcademicTask));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `users/${uid}/tasks`)
    );

    const habitsQ = query(collection(db, `users/${uid}/habits`), where('uid', '==', uid));
    const unsubHabits = onSnapshot(
      habitsQ,
      (snap) => {
        setCloudHabits(snap.docs.map((d) => d.data() as Habit));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `users/${uid}/habits`)
    );

    const logsQ = query(collection(db, `users/${uid}/focusLogs`), where('uid', '==', uid));
    const unsubLogs = onSnapshot(
      logsQ,
      (snap) => {
        setCloudFocusLogs(snap.docs.map((d) => d.data() as FocusLog));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `users/${uid}/focusLogs`)
    );

    const notesQ = query(collection(db, `users/${uid}/notes`), where('uid', '==', uid));
    const unsubNotes = onSnapshot(
      notesQ,
      (snap) => {
        setCloudNotes(snap.docs.map((d) => d.data() as StudyNote));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `users/${uid}/notes`)
    );

    const membershipsQ = query(
      collection(db, `users/${uid}/groupMemberships`),
      where('uid', '==', uid)
    );
    const unsubMemberships = onSnapshot(
      membershipsQ,
      (snap) => {
        const list = snap.docs.map((d) => d.data() as GroupMembership);
        setMemberships(list);
        setActiveGroupId((prev) =>
          prev && list.some((m) => m.groupId === prev) ? prev : list[0]?.groupId ?? null
        );
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `users/${uid}/groupMemberships`)
    );

    return () => {
      unsubProfile();
      unsubTasks();
      unsubHabits();
      unsubLogs();
      unsubNotes();
      unsubMemberships();
    };
  }, [authReady, user]);

  // Subscribe to active Study Group + individual member presence + peer nudges
  useEffect(() => {
    if (!user || !activeGroupId) {
      setActiveGroup(null);
      setGroupMembers({});
      setNudgesToMe([]);
      setNudgesFromMe([]);
      return;
    }

    const groupRef = doc(db, 'studyGroups', activeGroupId);
    const unsubGroup = onSnapshot(
      groupRef,
      (snap) => {
        if (snap.exists()) {
          setActiveGroup(snap.data() as StudyGroup);
        } else {
          setActiveGroup(null);
        }
      },
      (err) => handleFirestoreError(err, OperationType.GET, `studyGroups/${activeGroupId}`)
    );

    const toMeQ = query(
      collection(db, `studyGroups/${activeGroupId}/nudges`),
      where('toUid', '==', user.uid)
    );
    const fromMeQ = query(
      collection(db, `studyGroups/${activeGroupId}/nudges`),
      where('fromUid', '==', user.uid)
    );

    const unsubToMe = onSnapshot(
      toMeQ,
      (snap) => setNudgesToMe(snap.docs.map((d) => d.data() as AccountabilityNudge)),
      (err) => handleFirestoreError(err, OperationType.LIST, `studyGroups/${activeGroupId}/nudges`)
    );
    const unsubFromMe = onSnapshot(
      fromMeQ,
      (snap) => setNudgesFromMe(snap.docs.map((d) => d.data() as AccountabilityNudge)),
      (err) => handleFirestoreError(err, OperationType.LIST, `studyGroups/${activeGroupId}/nudges`)
    );

    return () => {
      unsubGroup();
      unsubToMe();
      unsubFromMe();
    };
  }, [user, activeGroupId]);

  useEffect(() => {
    if (!user || !activeGroup) {
      setGroupMembers({});
      return;
    }
    const unsubs = activeGroup.memberUids.map((memberUid) => {
      const mRef = doc(db, `studyGroups/${activeGroup.id}/members`, memberUid);
      return onSnapshot(
        mRef,
        (snap) => {
          if (snap.exists()) {
            setGroupMembers((prev) => ({
              ...prev,
              [memberUid]: snap.data() as GroupMember,
            }));
          }
        },
        (err) =>
          handleFirestoreError(
            err,
            OperationType.GET,
            `studyGroups/${activeGroup.id}/members/${memberUid}`
          )
      );
    });
    return () => {
      unsubs.forEach((u) => u());
    };
  }, [user, activeGroup?.id, activeGroup?.memberUids.join(',')]);

  const profile = user ? cloudProfile ?? getDefaultProfile(user.uid) : localState.profile;
  const tasks = user ? cloudTasks : localState.tasks;
  const habits = user ? cloudHabits : localState.habits;
  const focusLogs = user ? cloudFocusLogs : localState.focusLogs;
  const notes = user ? cloudNotes : localState.notes;

  const nudgesMap = new Map<string, AccountabilityNudge>();
  [...nudgesToMe, ...nudgesFromMe].forEach((n) => nudgesMap.set(n.id, n));
  const groupNudges = Array.from(nudgesMap.values());

  // --- Extras Mutations ---
  const setLanguage = useCallback((language: AppLanguage) => {
    setExtras((prev) => ({ ...prev, language }));
  }, []);

  const setThemePreset = useCallback((themePreset: ThemePreset) => {
    setExtras((prev) => ({ ...prev, themePreset }));
  }, []);

  const setSleepCutoff = useCallback((sleepCutoff: string) => {
    setExtras((prev) => ({ ...prev, sleepCutoff }));
  }, []);

  const setScratchpadText = useCallback((scratchpadText: string) => {
    setExtras((prev) => ({ ...prev, scratchpadText }));
  }, []);

  const addTimetableSlot = useCallback((slot: Omit<TimetableSlot, 'id'>) => {
    const newSlot: TimetableSlot = { ...slot, id: makeId('tt') };
    setExtras((prev) => ({ ...prev, timetableSlots: [...prev.timetableSlots, newSlot] }));
  }, []);

  const deleteTimetableSlot = useCallback((id: string) => {
    setExtras((prev) => ({
      ...prev,
      timetableSlots: prev.timetableSlots.filter((s) => s.id !== id),
    }));
  }, []);

  const addCourseAttendance = useCallback((course: Omit<CourseAttendance, 'id'>) => {
    const newCourse: CourseAttendance = { ...course, id: makeId('crs') };
    setExtras((prev) => ({
      ...prev,
      courseAttendance: [...prev.courseAttendance, newCourse],
    }));
  }, []);

  const markClassAttendance = useCallback((id: string, present: boolean) => {
    setExtras((prev) => ({
      ...prev,
      courseAttendance: prev.courseAttendance.map((c) =>
        c.id === id
          ? {
              ...c,
              attended: c.attended + (present ? 1 : 0),
              total: c.total + 1,
            }
          : c
      ),
    }));
  }, []);

  const updateCourseGrade = useCallback((id: string, expectedGpa: number) => {
    setExtras((prev) => ({
      ...prev,
      courseAttendance: prev.courseAttendance.map((c) =>
        c.id === id ? { ...c, expectedGpa: Math.max(0, Math.min(4, expectedGpa)) } : c
      ),
    }));
  }, []);

  const deleteCourseAttendance = useCallback((id: string) => {
    setExtras((prev) => ({
      ...prev,
      courseAttendance: prev.courseAttendance.filter((c) => c.id !== id),
    }));
  }, []);

  const toggleConnectionKeptToday = useCallback(() => {
    const todayKey = new Date().toISOString().slice(0, 10);
    setExtras((prev) => {
      const exists = prev.connectionKeptDates.includes(todayKey);
      return {
        ...prev,
        connectionKeptDates: exists
          ? prev.connectionKeptDates.filter((d) => d !== todayKey)
          : [...prev.connectionKeptDates, todayKey],
      };
    });
  }, []);

  const setTaskMeta = useCallback((taskId: string, patch: Partial<TaskMeta>) => {
    setExtras((prev) => {
      const current: TaskMeta = prev.taskMeta[taskId] ?? {
        priority: 'medium',
        starred: false,
        recurrence: 'none',
      };
      return {
        ...prev,
        taskMeta: {
          ...prev.taskMeta,
          [taskId]: { ...current, ...patch },
        },
      };
    });
  }, []);

  // --- Core Firestore / Local Mutations ---
  const updateProfile = useCallback(
    async (patch: Partial<UserProfile>) => {
      if (!user) {
        setLocalState((prev) => ({ ...prev, profile: { ...prev.profile, ...patch } }));
        return;
      }
      const ref = doc(db, 'users', user.uid);
      const allowedPatch: Record<string, unknown> = { updatedAt: serverTimestamp() };
      if (typeof patch.displayName === 'string') {
        allowedPatch.displayName = patch.displayName.slice(0, 100) || 'Student';
      }
      if (typeof patch.dailyFocusGoalMinutes === 'number') {
        allowedPatch.dailyFocusGoalMinutes = Math.max(15, Math.min(720, patch.dailyFocusGoalMinutes));
      }
      if (typeof patch.earnedLeisureMinutes === 'number') {
        allowedPatch.earnedLeisureMinutes = Math.max(0, Math.min(1440, patch.earnedLeisureMinutes));
      }
      if (typeof patch.connectionWindowStart === 'string') {
        allowedPatch.connectionWindowStart = patch.connectionWindowStart.slice(0, 10);
      }
      if (typeof patch.connectionWindowEnd === 'string') {
        allowedPatch.connectionWindowEnd = patch.connectionWindowEnd.slice(0, 10);
      }
      if (typeof patch.autoReplyTemplate === 'string') {
        allowedPatch.autoReplyTemplate = patch.autoReplyTemplate.slice(0, 300);
      }
      try {
        await updateDoc(ref, allowedPatch);
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `users/${user.uid}`);
      }
    },
    [user]
  );

  const logUrgeResisted = useCallback(
    async (trigger: UrgeLog['trigger']) => {
      const entry: UrgeLog = {
        id: makeId('urge'),
        trigger,
        dateKey: new Date().toISOString().slice(0, 10),
        timestamp: Date.now(),
      };
      setExtras((prev) => ({
        ...prev,
        urgesResisted: [entry, ...prev.urgesResisted].slice(0, 300),
      }));
      await updateProfile({
        earnedLeisureMinutes: (profile.earnedLeisureMinutes || 0) + 2,
      });
    },
    [profile.earnedLeisureMinutes, updateProfile]
  );

  const addTask = useCallback(
    async (
      input: Omit<AcademicTask, 'id' | 'uid' | 'createdAt' | 'updatedAt'>
    ): Promise<AcademicTask> => {
      const id = makeId('task');
      const uid = user?.uid ?? 'local-student';
      const newTask: AcademicTask = {
        ...input,
        id,
        uid,
        title: input.title.trim().slice(0, 160),
        courseCode: (input.courseCode.trim() || 'GEN').slice(0, 24),
        dueDate: input.dueDate.slice(0, 32),
        weightagePercent: Math.max(0, Math.min(100, Number(input.weightagePercent) || 0)),
        parentGoalId: (input.parentGoalId || '').slice(0, 128),
        subtasks: (input.subtasks || []).slice(0, 20),
      };

      if (!user) {
        setLocalState((prev) => ({ ...prev, tasks: [newTask, ...prev.tasks] }));
        return newTask;
      }

      const payload: Record<string, unknown> = {
        id: newTask.id,
        uid,
        title: newTask.title,
        courseCode: newTask.courseCode,
        dueDate: newTask.dueDate,
        weightagePercent: newTask.weightagePercent,
        goalHorizon: newTask.goalHorizon,
        parentGoalId: newTask.parentGoalId,
        status: newTask.status,
        subtasks: newTask.subtasks,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (newTask.calendarEventId) {
        payload.calendarEventId = newTask.calendarEventId.slice(0, 128);
      }

      try {
        await setDoc(doc(db, `users/${uid}/tasks`, id), payload);
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `users/${uid}/tasks/${id}`);
      }
      return newTask;
    },
    [user]
  );

  const updateTask = useCallback(
    async (taskId: string, patch: Partial<AcademicTask>) => {
      if (!user) {
        setLocalState((prev) => ({
          ...prev,
          tasks: prev.tasks.map((t) => (t.id === taskId ? { ...t, ...patch } : t)),
        }));
        return;
      }
      const uid = user.uid;
      const allowedPatch: Record<string, unknown> = { updatedAt: serverTimestamp() };
      if (typeof patch.title === 'string') allowedPatch.title = patch.title.trim().slice(0, 160);
      if (typeof patch.courseCode === 'string') allowedPatch.courseCode = patch.courseCode.trim().slice(0, 24);
      if (typeof patch.dueDate === 'string') allowedPatch.dueDate = patch.dueDate.slice(0, 32);
      if (typeof patch.weightagePercent === 'number') {
        allowedPatch.weightagePercent = Math.max(0, Math.min(100, patch.weightagePercent));
      }
      if (patch.goalHorizon) allowedPatch.goalHorizon = patch.goalHorizon;
      if (typeof patch.parentGoalId === 'string') allowedPatch.parentGoalId = patch.parentGoalId.slice(0, 128);
      if (patch.status) allowedPatch.status = patch.status;
      if (Array.isArray(patch.subtasks)) allowedPatch.subtasks = patch.subtasks.slice(0, 20);
      if (typeof patch.calendarEventId === 'string') {
        allowedPatch.calendarEventId = patch.calendarEventId.slice(0, 128);
      }

      try {
        await updateDoc(doc(db, `users/${uid}/tasks`, taskId), allowedPatch);
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `users/${uid}/tasks/${taskId}`);
      }
    },
    [user]
  );

  const deleteTask = useCallback(
    async (taskId: string) => {
      if (!user) {
        setLocalState((prev) => ({
          ...prev,
          tasks: prev.tasks.filter((t) => t.id !== taskId),
        }));
        return;
      }
      try {
        await deleteDoc(doc(db, `users/${user.uid}/tasks`, taskId));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `users/${user.uid}/tasks/${taskId}`);
      }
    },
    [user]
  );

  const addHabit = useCallback(
    async (input: Omit<Habit, 'id' | 'uid' | 'completedDates' | 'createdAt' | 'updatedAt'>) => {
      const id = makeId('habit');
      const uid = user?.uid ?? 'local-student';
      const newHabit: Habit = {
        ...input,
        id,
        uid,
        title: input.title.trim().slice(0, 120),
        targetPerWeek: Math.max(1, Math.min(7, Number(input.targetPerWeek) || 5)),
        completedDates: [],
      };

      if (!user) {
        setLocalState((prev) => ({ ...prev, habits: [newHabit, ...prev.habits] }));
        return;
      }
      try {
        await setDoc(doc(db, `users/${uid}/habits`, id), {
          id,
          uid,
          title: newHabit.title,
          category: newHabit.category,
          targetPerWeek: newHabit.targetPerWeek,
          completedDates: [],
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `users/${uid}/habits/${id}`);
      }
    },
    [user]
  );

  const toggleHabitDate = useCallback(
    async (habitId: string, dateKey: string) => {
      const target = habits.find((h) => h.id === habitId);
      if (!target) return;
      const exists = target.completedDates.includes(dateKey);
      const nextDates = (
        exists
          ? target.completedDates.filter((d) => d !== dateKey)
          : [...target.completedDates, dateKey]
      ).slice(-400);

      if (!user) {
        setLocalState((prev) => ({
          ...prev,
          habits: prev.habits.map((h) =>
            h.id === habitId ? { ...h, completedDates: nextDates } : h
          ),
        }));
        return;
      }
      try {
        await updateDoc(doc(db, `users/${user.uid}/habits`, habitId), {
          completedDates: nextDates,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `users/${user.uid}/habits/${habitId}`);
      }
    },
    [habits, user]
  );

  const deleteHabit = useCallback(
    async (habitId: string) => {
      if (!user) {
        setLocalState((prev) => ({
          ...prev,
          habits: prev.habits.filter((h) => h.id !== habitId),
        }));
        return;
      }
      try {
        await deleteDoc(doc(db, `users/${user.uid}/habits`, habitId));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `users/${user.uid}/habits/${habitId}`);
      }
    },
    [user]
  );

  const logFocusSession = useCallback(
    async (input: Omit<FocusLog, 'id' | 'uid' | 'createdAt'>) => {
      const id = makeId('focus');
      const uid = user?.uid ?? 'local-student';
      const durationMinutes = Math.max(1, Math.min(480, Math.round(input.durationMinutes)));
      const earnedDelta = input.completedCleanly ? Math.max(2, Math.round(durationMinutes * 0.25)) : 0;

      const logItem: FocusLog = {
        ...input,
        id,
        uid,
        durationMinutes,
        note: (input.note || '').slice(0, 300),
      };

      if (!user) {
        setLocalState((prev) => ({
          ...prev,
          focusLogs: [logItem, ...prev.focusLogs],
          profile: {
            ...prev.profile,
            earnedLeisureMinutes: prev.profile.earnedLeisureMinutes + earnedDelta,
          },
        }));
        return;
      }

      try {
        await setDoc(doc(db, `users/${uid}/focusLogs`, id), {
          id,
          uid,
          durationMinutes,
          mode: logItem.mode,
          completedCleanly: logItem.completedCleanly,
          interruptionReason: logItem.interruptionReason,
          note: logItem.note || '',
          dateKey: logItem.dateKey.slice(0, 16),
          createdAt: serverTimestamp(),
        });
        if (earnedDelta > 0) {
          await updateProfile({
            earnedLeisureMinutes: (profile.earnedLeisureMinutes || 0) + earnedDelta,
          });
        }
        if (activeGroupId) {
          const memberRef = doc(db, `studyGroups/${activeGroupId}/members`, uid);
          const myMember = groupMembers[uid];
          await updateDoc(memberRef, {
            status: 'idle',
            weeklyFocusMinutes:
              (myMember?.weeklyFocusMinutes ?? 0) +
              (input.completedCleanly ? durationMinutes : 0),
            lastBreachAt: input.completedCleanly ? myMember?.lastBreachAt || '' : new Date().toISOString(),
            updatedAt: serverTimestamp(),
          });
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `users/${uid}/focusLogs/${id}`);
      }
    },
    [user, profile.earnedLeisureMinutes, updateProfile, activeGroupId, groupMembers]
  );

  const addOrUpdateNote = useCallback(
    async (note: Omit<StudyNote, 'id' | 'uid' | 'createdAt' | 'updatedAt'> & { id?: string }) => {
      const isNew = !note.id;
      const id = note.id || makeId('note');
      const uid = user?.uid ?? 'local-student';
      const normalized: StudyNote = {
        id,
        uid,
        title: note.title.trim().slice(0, 160) || 'Untitled Note',
        courseCode: (note.courseCode.trim() || 'GEN').slice(0, 24),
        content: note.content.slice(0, 8000),
        flashcards: (note.flashcards || []).slice(0, 30),
      };

      if (!user) {
        setLocalState((prev) => ({
          ...prev,
          notes: isNew
            ? [normalized, ...prev.notes]
            : prev.notes.map((n) => (n.id === id ? normalized : n)),
        }));
        return id;
      }

      try {
        if (isNew) {
          await setDoc(doc(db, `users/${uid}/notes`, id), {
            ...normalized,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } else {
          await updateDoc(doc(db, `users/${uid}/notes`, id), {
            title: normalized.title,
            courseCode: normalized.courseCode,
            content: normalized.content,
            flashcards: normalized.flashcards,
            updatedAt: serverTimestamp(),
          });
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `users/${uid}/notes/${id}`);
      }
      return id;
    },
    [user]
  );

  const deleteNote = useCallback(
    async (noteId: string) => {
      if (!user) {
        setLocalState((prev) => ({
          ...prev,
          notes: prev.notes.filter((n) => n.id !== noteId),
        }));
        return;
      }
      try {
        await deleteDoc(doc(db, `users/${user.uid}/notes`, noteId));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `users/${user.uid}/notes/${noteId}`);
      }
    },
    [user]
  );

  // --- Study Groups & Peer Accountability ---
  const createStudyGroup = useCallback(
    async (name: string) => {
      if (!user) throw new Error('Sign in with Google to create or join collaborative study groups.');
      const groupId = makeId('grp');
      const inviteCode = `SF${Math.random().toString(36).slice(2, 7).toUpperCase()}`;
      const cleanName = name.trim().slice(0, 100) || 'Study Squad';

      try {
        await setDoc(doc(db, 'studyGroups', groupId), {
          id: groupId,
          name: cleanName,
          inviteCode,
          createdBy: user.uid,
          memberUids: [user.uid],
          timerStatus: 'idle',
          timerDurationMin: 25,
          timerStartedAt: 0,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        await setDoc(doc(db, `studyGroups/${groupId}/members`, user.uid), {
          uid: user.uid,
          displayName: (user.displayName || profile.displayName).slice(0, 100),
          status: 'idle',
          weeklyFocusMinutes: 0,
          pactEnabled: true,
          lastBreachAt: '',
          updatedAt: serverTimestamp(),
        });
        await setDoc(doc(db, 'groupInvites', inviteCode), {
          inviteCode,
          groupId,
          groupName: cleanName,
          createdBy: user.uid,
          createdAt: serverTimestamp(),
        });
        await setDoc(doc(db, `users/${user.uid}/groupMemberships`, groupId), {
          groupId,
          uid: user.uid,
          groupName: cleanName,
          inviteCode,
          joinedAt: serverTimestamp(),
        });
        setActiveGroupId(groupId);
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `studyGroups/${groupId}`);
      }
    },
    [user, profile.displayName]
  );

  const joinStudyGroup = useCallback(
    async (rawCode: string) => {
      if (!user) throw new Error('Sign in with Google to join a study group.');
      const code = rawCode.trim().toUpperCase();
      if (!/^[A-Z0-9_-]{4,16}$/.test(code)) {
        throw new Error('Enter a valid invite code (e.g. SF9K2A).');
      }
      const inviteSnap = await getDoc(doc(db, 'groupInvites', code));
      if (!inviteSnap.exists()) {
        throw new Error('No study group found for that invite code.');
      }
      const inviteData = inviteSnap.data() as {
        groupId: string;
        groupName: string;
        inviteCode: string;
      };
      if (memberships.some((m) => m.groupId === inviteData.groupId)) {
        setActiveGroupId(inviteData.groupId);
        return;
      }

      try {
        await updateDoc(doc(db, 'studyGroups', inviteData.groupId), {
          memberUids: arrayUnion(user.uid),
          updatedAt: serverTimestamp(),
        });
        await setDoc(doc(db, `studyGroups/${inviteData.groupId}/members`, user.uid), {
          uid: user.uid,
          displayName: (user.displayName || profile.displayName).slice(0, 100),
          status: 'idle',
          weeklyFocusMinutes: 0,
          pactEnabled: true,
          lastBreachAt: '',
          updatedAt: serverTimestamp(),
        });
        await setDoc(doc(db, `users/${user.uid}/groupMemberships`, inviteData.groupId), {
          groupId: inviteData.groupId,
          uid: user.uid,
          groupName: inviteData.groupName,
          inviteCode: inviteData.inviteCode,
          joinedAt: serverTimestamp(),
        });
        setActiveGroupId(inviteData.groupId);
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `studyGroups/${inviteData.groupId}`);
      }
    },
    [user, memberships, profile.displayName]
  );

  const updateGroupTimer = useCallback(
    async (status: 'idle' | 'running' | 'break', durationMin: number) => {
      if (!user || !activeGroup) return;
      try {
        await updateDoc(doc(db, 'studyGroups', activeGroup.id), {
          timerStatus: status,
          timerDurationMin: durationMin,
          timerStartedAt: status === 'idle' ? 0 : Date.now(),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `studyGroups/${activeGroup.id}`);
      }
    },
    [user, activeGroup]
  );

  const updateMyGroupStatus = useCallback(
    async (status: 'focusing' | 'break' | 'idle', pactEnabled?: boolean) => {
      if (!user || !activeGroup) return;
      const current = groupMembers[user.uid];
      try {
        await updateDoc(doc(db, `studyGroups/${activeGroup.id}/members`, user.uid), {
          status,
          pactEnabled: pactEnabled ?? current?.pactEnabled ?? true,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(
          err,
          OperationType.UPDATE,
          `studyGroups/${activeGroup.id}/members/${user.uid}`
        );
      }
    },
    [user, activeGroup, groupMembers]
  );

  const sendAccountabilityNudge = useCallback(
    async (toUid: string, toName: string, message: string, taskTitle = '') => {
      if (!user || !activeGroup) return;
      const nudgeId = makeId('ndg');
      try {
        await setDoc(doc(db, `studyGroups/${activeGroup.id}/nudges`, nudgeId), {
          id: nudgeId,
          groupId: activeGroup.id,
          fromUid: user.uid,
          fromName: (user.displayName || profile.displayName).slice(0, 100),
          toUid,
          toName: toName.slice(0, 100),
          message: message.trim().slice(0, 240),
          taskTitle: taskTitle.trim().slice(0, 120),
          acknowledged: false,
          createdAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(
          err,
          OperationType.CREATE,
          `studyGroups/${activeGroup.id}/nudges/${nudgeId}`
        );
      }
    },
    [user, activeGroup, profile.displayName]
  );

  const acknowledgeNudge = useCallback(
    async (nudgeId: string) => {
      if (!user || !activeGroup) return;
      try {
        await updateDoc(doc(db, `studyGroups/${activeGroup.id}/nudges`, nudgeId), {
          acknowledged: true,
        });
      } catch (err) {
        handleFirestoreError(
          err,
          OperationType.UPDATE,
          `studyGroups/${activeGroup.id}/nudges/${nudgeId}`
        );
      }
    },
    [user, activeGroup]
  );

  const loadStarterSemester = useCallback(async () => {
    const today = new Date();
    const fmt = (offsetDays: number) => {
      const d = new Date(today.getTime() + offsetDays * 86400000);
      return d.toISOString().slice(0, 10);
    };
    const bn = extras.language === 'bn';

    const monthlyGoal = await addTask({
      title: bn
        ? 'সব মূল কোর্সে মিডটার্মের সম্পূর্ণ প্রস্তুতি'
        : 'Complete Midterm Mastery Across All Core Courses',
      courseCode: 'SEMESTER',
      dueDate: fmt(24),
      weightagePercent: 40,
      goalHorizon: 'monthly',
      parentGoalId: '',
      status: 'in_progress',
      subtasks: [
        {
          id: makeId('sub'),
          title: bn ? 'সাপ্তাহিক প্রবলেম সেট সময়মতো শেষ করা' : 'Finish all weekly problem sets on time',
          done: true,
        },
        {
          id: makeId('sub'),
          title: bn ? '২টি পূর্ণাঙ্গ মক পরীক্ষা দেওয়া' : 'Complete 2 full mock practice exams',
          done: false,
        },
      ],
    });

    await addTask({
      title: bn
        ? 'লিনিয়ার অ্যালজেব্রা প্রবলেম সেট ৪ ও ল্যাব'
        : 'Linear Algebra Problem Set 4 & Eigenvalues Lab',
      courseCode: 'MATH 204',
      dueDate: fmt(2),
      weightagePercent: 15,
      goalHorizon: 'weekly',
      parentGoalId: monthlyGoal.id,
      status: 'in_progress',
      subtasks: [
        {
          id: makeId('sub'),
          title: bn ? 'ডায়াগোনালাইজেশন লেকচার নোট রিভিউ' : 'Review lecture notes on diagonalization',
          done: true,
        },
        { id: makeId('sub'), title: bn ? '১-৬ নং সমস্যা সমাধান' : 'Solve problems 1-6', done: false },
      ],
    });

    await addTask({
      title: bn
        ? 'সিস্টেমস ল্যাব রিপোর্ট: মেমরি হায়ারার্কি বিশ্লেষণ'
        : 'Systems Lab Report: Memory Hierarchy Analysis',
      courseCode: 'CSE 310',
      dueDate: fmt(1),
      weightagePercent: 20,
      goalHorizon: 'daily',
      parentGoalId: monthlyGoal.id,
      status: 'todo',
      subtasks: [
        {
          id: makeId('sub'),
          title: bn ? 'ক্যাশ মিস রেট গ্রাফ তৈরি' : 'Plot cache miss rate benchmarks',
          done: false,
        },
        {
          id: makeId('sub'),
          title: bn ? 'উপসংহার লেখা ও প্রুফরিড' : 'Draft conclusion & proofread',
          done: false,
        },
      ],
    });

    await addHabit({
      title: bn ? 'সকালে ৯০ মিনিট ফোন-মুক্ত গভীর পড়াশোনা' : '90m Phone-Free Morning Deep Study',
      category: 'digital_detox',
      targetPerWeek: 6,
    });
    await addHabit({
      title: bn ? '২০ মিনিট ফ্ল্যাশকার্ড রিভিশন' : 'Active Recall Flashcards Review (20m)',
      category: 'study',
      targetPerWeek: 5,
    });
    await addHabit({
      title: bn ? 'রাত ১১:৩০-এর আগে স্ক্রিন বন্ধ করা' : 'Devices Off Before 11:30 PM',
      category: 'sleep',
      targetPerWeek: 6,
    });

    await addOrUpdateNote({
      title: bn ? 'ক্যাশ লোকালিটি ও পাইপলাইন হ্যাজার্ডস' : 'Cache Locality & Pipeline Hazards',
      courseCode: 'CSE 310',
      content:
        '# Temporal vs Spatial Locality\n- **Temporal**: Recently accessed data is likely to be accessed again soon.\n- **Spatial**: Nearby memory addresses are fetched together in cache lines.',
      flashcards: [
        {
          id: makeId('fc'),
          front: 'What is Spatial Locality?',
          back: 'When accessing one memory address increases the likelihood of accessing nearby addresses soon.',
          mastered: false,
          weak: false,
        },
        {
          id: makeId('fc'),
          front: 'Name the 3 classic CPU cache miss types (3 Cs).',
          back: 'Compulsory (cold), Capacity, and Conflict misses.',
          mastered: false,
          weak: true,
        },
      ],
    });

    setExtras((prev) => ({
      ...prev,
      timetableSlots:
        prev.timetableSlots.length > 0
          ? prev.timetableSlots
          : [
              { id: makeId('tt'), day: 'Sun', startTime: '09:30', endTime: '11:00', courseCode: 'CSE 310', room: 'AB4-302' },
              { id: makeId('tt'), day: 'Mon', startTime: '11:30', endTime: '13:00', courseCode: 'MATH 204', room: 'SB-104' },
              { id: makeId('tt'), day: 'Wed', startTime: '14:00', endTime: '16:30', courseCode: 'CSE 310', room: 'Lab-2' },
            ],
      courseAttendance:
        prev.courseAttendance.length > 0
          ? prev.courseAttendance
          : [
              { id: makeId('crs'), courseCode: 'CSE 310', courseName: 'Operating Systems', attended: 19, total: 22, credits: 3, expectedGpa: 3.75 },
              { id: makeId('crs'), courseCode: 'MATH 204', courseName: 'Linear Algebra', attended: 15, total: 20, credits: 3, expectedGpa: 3.5 },
            ],
    }));
  }, [addTask, addHabit, addOrUpdateNote, extras.language]);

  return {
    user,
    authReady,
    profile,
    tasks,
    habits,
    focusLogs,
    notes,
    extras,
    memberships,
    activeGroupId,
    setActiveGroupId,
    activeGroup,
    groupMembers: Object.values(groupMembers),
    groupNudges,
    updateProfile,
    addTask,
    updateTask,
    deleteTask,
    addHabit,
    toggleHabitDate,
    deleteHabit,
    logFocusSession,
    logUrgeResisted,
    toggleConnectionKeptToday,
    addOrUpdateNote,
    deleteNote,
    createStudyGroup,
    joinStudyGroup,
    updateGroupTimer,
    updateMyGroupStatus,
    sendAccountabilityNudge,
    acknowledgeNudge,
    setLanguage,
    setThemePreset,
    setSleepCutoff,
    setScratchpadText,
    setTaskMeta,
    addTimetableSlot,
    deleteTimetableSlot,
    addCourseAttendance,
    markClassAttendance,
    updateCourseGrade,
    deleteCourseAttendance,
    loadStarterSemester,
  };
}
