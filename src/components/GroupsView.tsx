import React, { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import { Bell, Check, Copy, Play, Plus, Send, ShieldCheck, Square, Users, Zap } from 'lucide-react';
import { QUICK_NUDGES, t } from '../lib/i18n';
import type {
  AccountabilityNudge,
  AppLanguage,
  GroupMember,
  GroupMembership,
  StudyGroup,
} from '../types';

interface GroupsViewProps {
  language: AppLanguage;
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
  onSendNudge: (
    toUid: string,
    toName: string,
    message: string,
    taskTitle?: string
  ) => Promise<void>;
  onAcknowledgeNudge: (nudgeId: string) => Promise<void>;
}

const AVATAR_GRADIENTS = [
  'from-rose-500 to-pink-600',
  'from-blue-500 to-indigo-600',
  'from-emerald-500 to-teal-600',
  'from-amber-500 to-orange-500',
  'from-violet-500 to-purple-600',
];

const SPRINT_DURATIONS = [25, 50, 90];

export const GroupsView: React.FC<GroupsViewProps> = ({
  language,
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
}) => {
  const [groupName, setGroupName] = useState('');
  const [joinCode, setJoinCode] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [copiedCode, setCopiedCode] = useState(false);
  const [bannerFailed, setBannerFailed] = useState(false);

  const [sprintMinutes, setSprintMinutes] = useState<number>(25);
  const [targetUid, setTargetUid] = useState('');
  const [nudgeMessage, setNudgeMessage] = useState('');
  const [nudgeTask, setNudgeTask] = useState('');
  const [quickSentIdx, setQuickSentIdx] = useState<number | null>(null);

  const [syncedRemainingSec, setSyncedRemainingSec] = useState(0);
  const [localRoomActive, setLocalRoomActive] = useState(false);
  const [localRunning, setLocalRunning] = useState(false);
  const [localSecLeft, setLocalSecLeft] = useState(25 * 60);
  const [localStatus, setLocalStatus] = useState<'idle' | 'focusing' | 'break'>('idle');

  useEffect(() => {
    if (!localRunning) return;
    const id = window.setInterval(() => {
      setLocalSecLeft((prev) => {
        if (prev <= 1) {
          setLocalRunning(false);
          setLocalStatus('break');
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [localRunning]);

  useEffect(() => {
    if (!activeGroup || activeGroup.timerStatus === 'idle' || !activeGroup.timerStartedAt) {
      setSyncedRemainingSec((activeGroup?.timerDurationMin ?? sprintMinutes) * 60);
      return;
    }

    const tick = () => {
      const elapsedSec = Math.floor((Date.now() - activeGroup.timerStartedAt) / 1000);
      const totalSec = activeGroup.timerDurationMin * 60;
      setSyncedRemainingSec(Math.max(0, totalSec - elapsedSec));
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [activeGroup?.timerStatus, activeGroup?.timerDurationMin, activeGroup?.timerStartedAt, sprintMinutes]);

  useEffect(() => {
    const otherMember = groupMembers.find((m) => m.uid !== user?.uid);
    if (otherMember && !targetUid) {
      setTargetUid(otherMember.uid);
    }
  }, [groupMembers, user?.uid, targetUid]);

  if (!user) {
    if (localRoomActive) {
      const lmm = String(Math.floor(localSecLeft / 60)).padStart(2, '0');
      const lss = String(localSecLeft % 60).padStart(2, '0');
      return (
        <div className="surface-card p-6 max-w-2xl mx-auto space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <span className="w-9 h-9 rounded-xl bg-gradient-to-br from-rose-500 to-pink-600 text-white flex items-center justify-center shadow-sm">
                <Users className="w-4 h-4" />
              </span>
              <div>
                <h2 className="text-lg font-extrabold text-slate-900 dark:text-slate-100">
                  {t(language, 'Free Local Study Room', 'ফ্রি লোকাল স্টাডি রুম')}
                </h2>
                <p className="text-xs text-slate-500">
                  {t(language, 'Works offline · No sign-in required', 'অফলাইনেও চলে · সাইন-ইন ছাড়াই')}
                </p>
              </div>
            </div>
            <button onClick={onSignIn} className="btn-secondary !px-3 !py-1.5 !text-xs">
              {t(language, 'Sign in for Friend Sync (Free)', 'বন্ধুদের সাথে সিঙ্ক করুন (ফ্রি)')}
            </button>
          </div>

          <div className="p-6 rounded-2xl bg-gradient-to-br from-rose-50/70 to-amber-50/70 dark:from-rose-950/30 dark:to-amber-950/20 border border-rose-200/80 dark:border-rose-900/60 text-center space-y-4">
            <div className="flex items-center justify-center gap-2">
              {SPRINT_DURATIONS.map((m) => (
                <button
                  key={m}
                  onClick={() => {
                    setLocalRunning(false);
                    setSprintMinutes(m);
                    setLocalSecLeft(m * 60);
                  }}
                  className={`px-3 py-1.5 rounded-xl text-xs font-mono font-bold cursor-pointer ${
                    sprintMinutes === m
                      ? 'bg-rose-600 text-white shadow-sm'
                      : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
                  }`}
                >
                  {m}m
                </button>
              ))}
            </div>

            <div className="text-5xl font-black font-mono tabular-nums text-slate-900 dark:text-slate-50">
              {lmm}:{lss}
            </div>

            <div className="flex items-center justify-center gap-2">
              <button
                onClick={() => {
                  if (localRunning) {
                    setLocalRunning(false);
                    setLocalStatus('idle');
                  } else {
                    if (localSecLeft === 0) setLocalSecLeft(sprintMinutes * 60);
                    setLocalRunning(true);
                    setLocalStatus('focusing');
                  }
                }}
                className="btn-rose !px-5 !py-2.5 !text-xs"
              >
                {localRunning ? <Square className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                <span>
                  {localRunning
                    ? t(language, 'Pause Sprint', 'বিরতি')
                    : t(language, 'Start Sprint', 'স্প্রিন্ট শুরু')}
                </span>
              </button>
              <button
                onClick={() => {
                  setLocalRunning(false);
                  setLocalSecLeft(sprintMinutes * 60);
                  setLocalStatus('idle');
                }}
                className="btn-secondary !px-4 !py-2.5 !text-xs"
              >
                {t(language, 'Reset', 'রিসেট')}
              </button>
            </div>

            <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
              {t(language, 'Status:', 'অবস্থা:')}{' '}
              <span className="text-rose-600 dark:text-rose-400">
                {localStatus === 'focusing'
                  ? t(language, 'Focusing', 'মনোযোগী পড়া চলছে')
                  : localStatus === 'break'
                  ? t(language, 'Break Time', 'বিরতির সময়')
                  : t(language, 'Ready', 'প্রস্তুত')}
              </span>
            </p>
          </div>
        </div>
      );
    }

    return (
      <div className="surface-card overflow-hidden max-w-3xl mx-auto grid grid-cols-1 md:grid-cols-12 items-stretch border border-rose-200/80 dark:border-rose-900/60">
        <div className="md:col-span-5 relative min-h-[200px] bg-rose-950">
          {!bannerFailed && (
            <img
              src="/src/assets/images/study_group_desk_1795766413885.jpg"
              alt="Collaborative university study table with notebooks"
              referrerPolicy="no-referrer"
              onError={() => setBannerFailed(true)}
              className="absolute inset-0 w-full h-full object-cover"
            />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-rose-950/80 via-slate-950/30 to-transparent" />
        </div>
        <div className="md:col-span-7 p-8 bg-gradient-to-br from-white via-rose-50/40 to-amber-50/40 dark:from-slate-900 dark:to-slate-900 flex flex-col justify-center space-y-4">
          <div className="inline-flex items-center gap-2 text-rose-600 dark:text-rose-400">
            <Users className="w-5 h-5" />
            <span className="text-xs font-bold">
              {t(language, 'Live Peer Accountability (100% Free)', 'লাইভ গ্রুপ জবাবদিহিতা (সম্পূর্ণ ফ্রি)')}
            </span>
          </div>
          <h2 className="text-2xl font-extrabold text-slate-900 dark:text-slate-100 text-balance">
            {t(language, 'Study Together, Stay Accountable', 'বন্ধুদের সাথে একসাথে পড়ুন ও মনোযোগ রাখুন')}
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
            {t(
              language,
              'Sign in free with Google to sync group Pomodoro rooms with friends, or start an instant local sprint room right away.',
              'বিনামূল্যে গুগল দিয়ে সাইন ইন করে বন্ধুদের সাথে সিঙ্কড স্টাডি রুম চালান, অথবা সাইন-ইন ছাড়াই লোকাল স্টাডি রুম শুরু করুন।'
            )}
          </p>
          <div className="pt-1 flex flex-wrap items-center gap-2.5">
            <button onClick={onSignIn} className="btn-rose">
              {t(language, 'Sign in with Google (Free)', 'গুগল দিয়ে সাইন ইন (ফ্রি)')}
            </button>
            <button onClick={() => setLocalRoomActive(true)} className="btn-secondary">
              <Play className="w-3.5 h-3.5" />
              <span>{t(language, 'Open Local Room', 'লোকাল রুম খুলুন')}</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    if (!groupName.trim()) return;
    try {
      await onCreateGroup(groupName);
      setGroupName('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to create group.');
    }
  };

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    if (!joinCode.trim()) return;
    try {
      await onJoinGroup(joinCode);
      setJoinCode('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to join group.');
    }
  };

  const resolveRecipient = () =>
    groupMembers.find((m) => m.uid === targetUid) ?? groupMembers.find((m) => m.uid === user.uid);

  const handleSendNudgeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nudgeMessage.trim()) return;
    const recipient = resolveRecipient();
    if (!recipient) return;
    await onSendNudge(recipient.uid, recipient.displayName, nudgeMessage, nudgeTask);
    setNudgeMessage('');
    setNudgeTask('');
  };

  const handleQuickNudge = async (idx: number, text: string) => {
    const recipient = resolveRecipient();
    if (!recipient) {
      setNudgeMessage(text);
      return;
    }
    await onSendNudge(recipient.uid, recipient.displayName, text, nudgeTask);
    setQuickSentIdx(idx);
    setTimeout(() => setQuickSentIdx(null), 1500);
  };

  const myMember = groupMembers.find((m) => m.uid === user.uid);
  const mm = String(Math.floor(syncedRemainingSec / 60)).padStart(2, '0');
  const ss = String(syncedRemainingSec % 60).padStart(2, '0');

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-slate-50">
            {t(language, 'Collaborative Study Groups', 'যৌথ স্টাডি গ্রুপ')}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            {t(
              language,
              'Synced virtual study rooms, accountability pacts, and 1-tap peer reminders.',
              'সিঙ্কড ভার্চুয়াল স্টাডি রুম, মনোযোগ চুক্তি এবং ১-ট্যাপ রিমাইন্ডার।'
            )}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <form onSubmit={handleCreate} className="flex gap-2">
            <input
              type="text"
              value={groupName}
              onChange={(e) => setGroupName(e.target.value)}
              placeholder={t(language, 'New group name...', 'নতুন গ্রুপের নাম...')}
              className="rounded-xl border-2 border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 w-36 focus:border-rose-400 focus:outline-none"
            />
            <button type="submit" className="btn-rose !px-3.5 !py-2 !text-xs">
              <Plus className="w-3.5 h-3.5" />
              <span>{t(language, 'Create', 'তৈরি')}</span>
            </button>
          </form>

          <form onSubmit={handleJoin} className="flex gap-2">
            <input
              type="text"
              value={joinCode}
              onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
              placeholder={t(language, 'Invite code...', 'ইনভাইট কোড...')}
              className="rounded-xl border-2 border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-mono text-slate-900 dark:text-slate-100 w-28 focus:border-emerald-400 focus:outline-none"
            />
            <button type="submit" className="btn-emerald !px-3.5 !py-2 !text-xs">
              {t(language, 'Join', 'যোগ দিন')}
            </button>
          </form>
        </div>
      </div>

      {errorMsg && (
        <div className="rounded-xl border-2 border-rose-300 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 px-4 py-3 text-xs font-medium text-rose-700 dark:text-rose-300">
          {errorMsg}
        </div>
      )}

      {memberships.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          {memberships.map((m) => (
            <button
              key={m.groupId}
              onClick={() => onSelectGroup(m.groupId)}
              className={
                activeGroup?.id === m.groupId
                  ? 'btn-rose !px-4 !py-2 !text-xs'
                  : 'btn-secondary !px-4 !py-2 !text-xs'
              }
            >
              {m.groupName}
            </button>
          ))}
        </div>
      )}

      {!activeGroup ? (
        <div className="surface-card p-10 text-center space-y-2 border-t-4 border-t-rose-500">
          <p className="text-sm font-bold text-slate-800 dark:text-slate-200">
            {t(language, 'No study group selected', 'কোনো স্টাডি গ্রুপ নির্বাচিত নেই')}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {t(
              language,
              "Create a study squad above or enter a friend's invite code to start studying together.",
              'উপরে নতুন একটি গ্রুপ তৈরি করুন অথবা বন্ধুর ইনভাইট কোড দিয়ে যোগ দিন।'
            )}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Synced Room Timer + Members */}
          <div className="lg:col-span-7 space-y-6">
            <section className="surface-card overflow-hidden border-2 border-rose-200/80 dark:border-rose-900/60">
              <div className="relative p-6 text-white bg-indigo-950">
                {!bannerFailed && (
                  <img
                    src="/src/assets/images/study_group_desk_1795766413885.jpg"
                    alt="Collaborative study table"
                    referrerPolicy="no-referrer"
                    onError={() => setBannerFailed(true)}
                    className="absolute inset-0 w-full h-full object-cover opacity-40"
                  />
                )}
                <div className="absolute inset-0 bg-gradient-to-b from-rose-950/75 via-indigo-950/80 to-slate-950/95" />
                <div className="relative z-10 space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h2 className="text-xl font-extrabold">{activeGroup.name}</h2>
                      <p className="text-xs text-rose-200">
                        {t(
                          language,
                          'Share invite code with classmates to study live together',
                          'একসাথে লাইভ পড়তে সহপাঠীদের ইনভাইট কোডটি দিন'
                        )}
                      </p>
                    </div>
                    <button
                      onClick={() => {
                        navigator.clipboard?.writeText(activeGroup.inviteCode);
                        setCopiedCode(true);
                        setTimeout(() => setCopiedCode(false), 1800);
                      }}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-mono font-bold rounded-xl bg-amber-400/20 hover:bg-amber-400/30 border border-amber-300/40 text-amber-200 cursor-pointer transition-colors"
                    >
                      {copiedCode ? (
                        <Check className="w-3.5 h-3.5 text-emerald-300" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      <span>{activeGroup.inviteCode}</span>
                    </button>
                  </div>

                  {/* Sprint Duration Selector */}
                  <div className="flex items-center justify-center gap-2">
                    {SPRINT_DURATIONS.map((mins) => {
                      const active = sprintMinutes === mins;
                      return (
                        <button
                          key={mins}
                          onClick={() => setSprintMinutes(mins)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-mono font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                            active
                              ? 'bg-white text-slate-950 shadow-sm'
                              : 'bg-white/10 text-rose-100 hover:bg-white/20 border border-white/15'
                          }`}
                        >
                          {mins}m {t(language, 'sprint', 'সেশন')}
                        </button>
                      );
                    })}
                  </div>

                  <div className="py-2 text-center space-y-2">
                    <span
                      className={`inline-block px-3 py-0.5 rounded-md text-xs font-bold capitalize ${
                        activeGroup.timerStatus === 'running'
                          ? 'bg-emerald-500/25 text-emerald-300 border border-emerald-400/40'
                          : 'bg-white/15 text-rose-200'
                      }`}
                    >
                      {t(language, 'Shared Room Timer', 'রুম টাইমার')} · {activeGroup.timerStatus}
                    </span>
                    <div className="text-6xl font-extrabold font-mono tabular-nums tracking-tight text-white">
                      {mm}:{ss}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                    <div className="flex items-center gap-2.5">
                      <button
                        onClick={() => {
                          onUpdateGroupTimer('running', sprintMinutes);
                          onUpdateMyStatus('focusing');
                        }}
                        className="btn-emerald !px-4 !py-2 !text-xs"
                      >
                        <Play className="w-3.5 h-3.5 fill-current" />
                        <span>
                          {t(language, `Start ${sprintMinutes}m Sprint`, `${sprintMinutes} মি. শুরু`)}
                        </span>
                      </button>
                      <button
                        onClick={() => {
                          onUpdateGroupTimer('idle', sprintMinutes);
                          onUpdateMyStatus('idle');
                        }}
                        className="btn-rose !px-3.5 !py-2 !text-xs"
                      >
                        <Square className="w-3.5 h-3.5" />
                        <span>{t(language, 'Stop', 'বন্ধ')}</span>
                      </button>
                    </div>

                    {myMember && (
                      <button
                        onClick={() => onUpdateMyStatus(myMember.status, !myMember.pactEnabled)}
                        className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold rounded-xl border-2 cursor-pointer transition-colors ${
                          myMember.pactEnabled
                            ? 'bg-emerald-500/25 border-emerald-400 text-emerald-200'
                            : 'bg-white/10 border-white/25 text-slate-200'
                        }`}
                      >
                        <ShieldCheck className="w-3.5 h-3.5" />
                        <span>
                          {t(language, 'Pact', 'চুক্তি')}:{' '}
                          {myMember.pactEnabled ? t(language, 'Active', 'চালু') : t(language, 'Off', 'বন্ধ')}
                        </span>
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </section>

            {/* Member Presence & Weekly Consistency */}
            <section className="surface-card p-6 space-y-4 border-t-4 border-t-indigo-500">
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                {t(language, 'Group Members & Weekly Focus', 'সদস্য ও সাপ্তাহিক পড়াশোনা')} (
                {groupMembers.length})
              </h3>
              <div className="space-y-2.5">
                {groupMembers
                  .slice()
                  .sort((a, b) => b.weeklyFocusMinutes - a.weeklyFocusMinutes)
                  .map((member, idx) => {
                    const grad = AVATAR_GRADIENTS[idx % AVATAR_GRADIENTS.length];
                    const statusStyle =
                      member.status === 'focusing'
                        ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300'
                        : member.status === 'break'
                        ? 'bg-amber-100 text-amber-700 dark:bg-amber-950/70 dark:text-amber-300'
                        : 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300';
                    return (
                      <div
                        key={member.uid}
                        className="p-3 rounded-xl bg-slate-50/80 dark:bg-slate-800/40 border border-slate-200/70 dark:border-slate-800 flex items-center justify-between gap-4"
                      >
                        <div className="flex items-center gap-3">
                          <div
                            className={`w-9 h-9 rounded-xl bg-gradient-to-br ${grad} text-white text-xs font-extrabold flex items-center justify-center shadow-sm shrink-0`}
                          >
                            {member.displayName.charAt(0).toUpperCase()}
                          </div>
                          <div>
                            <p className="text-sm font-bold text-slate-900 dark:text-slate-100">
                              {member.displayName}{' '}
                              {member.uid === user.uid ? t(language, '(You)', '(আপনি)') : ''}
                            </p>
                            <div className="flex items-center gap-2 text-xs mt-0.5">
                              <span className={`px-2 py-0.5 rounded-md font-bold capitalize ${statusStyle}`}>
                                {member.status}
                              </span>
                              <span className="text-slate-500 dark:text-slate-400">
                                {member.pactEnabled
                                  ? t(language, 'Accountability Pact On', 'মনোযোগ চুক্তি চালু')
                                  : t(language, 'Solo Mode', 'একক মোড')}
                              </span>
                            </div>
                          </div>
                        </div>
                        <span className="px-2.5 py-1 rounded-lg bg-indigo-100 dark:bg-indigo-950/70 text-sm font-mono tabular-nums font-extrabold text-indigo-700 dark:text-indigo-300">
                          {member.weeklyFocusMinutes}m
                        </span>
                      </div>
                    );
                  })}
              </div>
            </section>
          </div>

          {/* Peer Accountability Reminders */}
          <section className="lg:col-span-5 surface-card p-6 space-y-5 border-t-4 border-t-amber-500">
            <div className="flex items-center gap-2.5">
              <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-amber-500 to-orange-500 text-white flex items-center justify-center shadow-sm">
                <Bell className="w-4 h-4" />
              </span>
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                {t(language, 'Peer Accountability Nudges', 'বন্ধুদের জন্য রিমাইন্ডার ও নাজ')}
              </h3>
            </div>

            {/* 1-Tap Quick Nudges */}
            <div className="space-y-2">
              <p className="text-xs font-bold text-slate-600 dark:text-slate-400 flex items-center gap-1.5">
                <Zap className="w-3.5 h-3.5 text-amber-500" />
                <span>{t(language, '1-Tap Quick Nudges', '১-ট্যাপ কুইক নাজ')}</span>
              </p>
              <div className="flex flex-wrap gap-1.5">
                {QUICK_NUDGES.map((n, idx) => {
                  const text = language === 'bn' ? n.bn : n.en;
                  const sent = quickSentIdx === idx;
                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => handleQuickNudge(idx, text)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors text-left cursor-pointer ${
                        sent
                          ? 'bg-emerald-100 border-emerald-300 text-emerald-800 dark:bg-emerald-950/60 dark:border-emerald-700 dark:text-emerald-300'
                          : 'bg-amber-50/70 dark:bg-amber-950/20 border-amber-200 dark:border-amber-900/50 text-amber-900 dark:text-amber-200 hover:bg-amber-100 dark:hover:bg-amber-950/40'
                      }`}
                    >
                      {sent ? `${t(language, 'Sent ✓', 'পাঠানো হয়েছে ✓')}` : text}
                    </button>
                  );
                })}
              </div>
            </div>

            <form onSubmit={handleSendNudgeSubmit} className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  {t(language, 'Peer / Study Partner', 'পড়ার সঙ্গী')}
                </label>
                <select
                  value={targetUid}
                  onChange={(e) => setTargetUid(e.target.value)}
                  className="w-full rounded-xl border-2 border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:border-amber-500 focus:outline-none"
                >
                  {groupMembers.map((m) => (
                    <option key={m.uid} value={m.uid}>
                      {m.displayName}{' '}
                      {m.uid === user.uid ? t(language, '(Self-Reminder)', '(নিজের রিমাইন্ডার)') : ''}
                    </option>
                  ))}
                </select>
              </div>
              <input
                type="text"
                value={nudgeTask}
                onChange={(e) => setNudgeTask(e.target.value)}
                placeholder={t(
                  language,
                  'Linked task/deadline (optional, e.g. Physics Lab)',
                  'কাজের নাম (ঐচ্ছিক, যেমন Physics Lab)'
                )}
                className="w-full rounded-xl border-2 border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:border-amber-500 focus:outline-none"
              />
              <div className="flex gap-2">
                <input
                  type="text"
                  value={nudgeMessage}
                  onChange={(e) => setNudgeMessage(e.target.value)}
                  placeholder={t(
                    language,
                    'Write an encouraging accountability nudge...',
                    'উৎসাহমূলক মেসেজ লিখুন...'
                  )}
                  className="flex-1 rounded-xl border-2 border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:border-amber-500 focus:outline-none"
                />
                <button type="submit" className="btn-amber !px-3.5 !py-2 !text-xs">
                  <Send className="w-3.5 h-3.5" />
                  <span>{t(language, 'Send', 'পাঠান')}</span>
                </button>
              </div>
            </form>

            <div className="space-y-2.5 pt-2">
              {groupNudges.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400 py-4 text-center">
                  {t(
                    language,
                    'No accountability reminders yet. Send a nudge to keep a friend on track.',
                    'এখনো কোনো রিমাইন্ডার নেই। বন্ধুকে উৎসাহ দিতে একটি নাজ পাঠান।'
                  )}
                </p>
              ) : (
                groupNudges.map((nudge) => (
                  <div
                    key={nudge.id}
                    className="p-3.5 rounded-xl bg-amber-50/60 dark:bg-amber-950/20 border border-amber-200/80 dark:border-amber-900/50 space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-400">
                      <span>
                        <strong className="text-slate-900 dark:text-slate-100">
                          {nudge.fromName}
                        </strong>{' '}
                        → {nudge.toName}
                      </span>
                      {nudge.toUid === user.uid && !nudge.acknowledged ? (
                        <button
                          onClick={() => onAcknowledgeNudge(nudge.id)}
                          className="btn-emerald !px-2.5 !py-1 !text-[11px] !rounded-lg"
                        >
                          {t(language, 'Acknowledge', 'নিশ্চিত করুন')}
                        </button>
                      ) : (
                        <span
                          className={`px-2 py-0.5 rounded-md font-bold ${
                            nudge.acknowledged
                              ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300'
                              : 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                          }`}
                        >
                          {nudge.acknowledged
                            ? t(language, 'Acknowledged', 'গৃহীত')
                            : t(language, 'Sent', 'পাঠানো')}
                        </span>
                      )}
                    </div>
                    <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                      {nudge.message}
                    </p>
                    {nudge.taskTitle && (
                      <p className="text-xs text-amber-700 dark:text-amber-300 font-mono font-semibold">
                        {t(language, 'Task', 'কাজ')}: {nudge.taskTitle}
                      </p>
                    )}
                  </div>
                ))
              )}
            </div>
          </section>
        </div>
      )}
    </div>
  );
};
