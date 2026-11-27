import type {
  AIRebalanceRecommendation,
  AIWeeklyInsight,
  AppLanguage,
  GoalHorizon,
} from '../types';

export interface ParsedSyllabusTask {
  title: string;
  courseCode: string;
  dueDate: string;
  weightagePercent: number;
  goalHorizon: GoalHorizon;
  subtasks: string[];
}

export interface GeneratedFlashcard {
  front: string;
  back: string;
}

function addDaysISO(baseISO: string, days: number): string {
  const base = /^\d{4}-\d{2}-\d{2}$/.test(baseISO)
    ? new Date(`${baseISO}T00:00:00Z`)
    : new Date();
  const next = new Date(base.getTime() + days * 86400000);
  return next.toISOString().slice(0, 10);
}

const MONTH_MAP: Record<string, number> = {
  jan: 0, january: 0,
  feb: 1, february: 1,
  mar: 2, march: 2,
  apr: 3, april: 3,
  may: 4,
  jun: 5, june: 5,
  jul: 6, july: 6,
  aug: 7, august: 7,
  sep: 8, sept: 8, september: 8,
  oct: 9, october: 9,
  nov: 10, november: 10,
  dec: 11, december: 11,
};

function extractDueDate(line: string, currentDate: string, fallbackOffsetDays: number): string {
  // 1. Explicit YYYY-MM-DD
  const isoMatch = line.match(/\b(\d{4}-\d{2}-\d{2})\b/);
  if (isoMatch) return isoMatch[1];

  const baseYear = Number(currentDate.slice(0, 4)) || new Date().getFullYear();

  // 2. Month Day (e.g. Nov 30, December 5)
  const monthDayMatch = line.match(
    /\b(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t|tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+(\d{1,2})\b/i
  );
  if (monthDayMatch) {
    const month = MONTH_MAP[monthDayMatch[1].toLowerCase()];
    const day = Math.min(31, Math.max(1, Number(monthDayMatch[2])));
    if (month !== undefined) {
      const candidate = new Date(Date.UTC(baseYear, month, day));
      const candidateISO = candidate.toISOString().slice(0, 10);
      if (candidateISO < currentDate) {
        return new Date(Date.UTC(baseYear + 1, month, day)).toISOString().slice(0, 10);
      }
      return candidateISO;
    }
  }

  // 3. Relative keywords
  const lower = line.toLowerCase();
  if (/\b(today|আজ)\b/i.test(lower)) return currentDate;
  if (/\b(tomorrow|আগামীকাল)\b/i.test(lower)) return addDaysISO(currentDate, 1);
  if (/\b(next week|আগামী সপ্তাহ)\b/i.test(lower)) return addDaysISO(currentDate, 7);
  if (/\b(next month|আগামী মাস)\b/i.test(lower)) return addDaysISO(currentDate, 21);

  return addDaysISO(currentDate, fallbackOffsetDays);
}

function buildSmartSubtasks(title: string, language: AppLanguage): string[] {
  const lower = title.toLowerCase();
  const bn = language === 'bn';

  if (/exam|mid|final|quiz|test|পরীক্ষা|কুইজ|মিড/i.test(lower)) {
    return bn
      ? [
          'লেকচার স্লাইড ও মূল সূত্রগুলো একবার পড়ে নোট করা',
          'বিগত প্রশ্ন বা প্র্যাকটিস সমস্যা সমাধান করা',
          'দুর্বল টপিকগুলোর ফ্ল্যাশকার্ড রিভিশন দেওয়া',
        ]
      : [
          'Review lecture slides and summarize key formulas',
          'Solve past questions or practice problems',
          'Self-test weak concepts with active-recall flashcards',
        ];
  }

  if (/lab|code|program|project|report|প্রজেক্ট|ল্যাব|রিপোর্ট/i.test(lower)) {
    return bn
      ? [
          'মূল রিকোয়ারমেন্ট ও আউটলাইন খাতায় সাজানো',
          'মূল অংশ / কোড / ডাটা তৈরি ও টেস্ট করা',
          'চূড়ান্ত ফরম্যাটিং ও জমা দেওয়ার আগে যাচাই করা',
        ]
      : [
          'Break down requirements and draft the structure',
          'Build and test the core implementation or analysis',
          'Proofread formatting and verify submission checklist',
        ];
  }

  return bn
    ? [
        'টপিকের মূল পয়েন্ট ও প্রশ্নগুলো চিহ্নিত করা',
        'প্রথম খসড়া বা সমাধান তৈরি করা',
        'রিভিউ করে চূড়ান্ত কাজ সম্পন্ন করা',
      ]
    : [
        'Outline key requirements and gather references',
        'Complete the first draft or problem set',
        'Review carefully and finalize for submission',
      ];
}

export function parseSyllabusSmart(
  rawText: string,
  currentDate: string,
  language: AppLanguage
): ParsedSyllabusTask[] {
  const globalCourseMatch = rawText.match(/\b([A-Z]{2,5}[\s-]?\d{3}[A-Z]?)\b/);
  const globalCourse = globalCourseMatch ? globalCourseMatch[1].replace(/\s+/g, ' ').toUpperCase() : 'COURSE';

  const rawSegments = rawText
    .split(/\r?\n|(?<=[.?!])\s+(?=[A-Z0-9\u0980-\u09FF])/)
    .map((s) => s.replace(/^[\s\-•*\d.)]+/, '').trim())
    .filter((s) => s.length >= 4);

  const segments = rawSegments.length > 0 ? rawSegments.slice(0, 8) : [rawText.trim()];

  return segments.map((seg, idx) => {
    const courseMatch = seg.match(/\b([A-Z]{2,5}[\s-]?\d{3}[A-Z]?)\b/);
    const courseCode = courseMatch
      ? courseMatch[1].replace(/\s+/g, ' ').toUpperCase()
      : globalCourse;

    const weightMatch = seg.match(/(\d{1,2})\s*%/);
    const inferredWeight = /final|exam|ফাইনাল/i.test(seg)
      ? 30
      : /mid|মিড/i.test(seg)
      ? 20
      : /project|প্রজেক্ট/i.test(seg)
      ? 20
      : /quiz|কুইজ/i.test(seg)
      ? 5
      : 10;
    const weightagePercent = weightMatch ? Math.min(100, Number(weightMatch[1])) : inferredWeight;

    const dueDate = extractDueDate(seg, currentDate, (idx + 1) * 3);

    const horizon: GoalHorizon =
      /final|project|term|month|ফাইনাল|প্রজেক্ট/i.test(seg)
        ? 'monthly'
        : /assignment|mid|quiz|week|অ্যাসাইনমেন্ট|কুইজ|মিড/i.test(seg)
        ? 'weekly'
        : 'daily';

    const cleanTitle = seg
      .replace(/\b\d{4}-\d{2}-\d{2}\b/g, '')
      .replace(/\(\s*\d{1,2}%\s*\)/g, '')
      .replace(/\s{2,}/g, ' ')
      .trim()
      .slice(0, 120);

    const title = cleanTitle || seg.slice(0, 120);

    return {
      title,
      courseCode,
      dueDate,
      weightagePercent,
      goalHorizon: horizon,
      subtasks: buildSmartSubtasks(title, language),
    };
  });
}

export function rebalanceScheduleSmart(
  tasks: Array<{ id: string; title: string; dueDate: string; weightagePercent: number; status: string }>,
  dailyFocusGoalMinutes: number,
  currentDate: string,
  language: AppLanguage
): AIRebalanceRecommendation[] {
  const pending = tasks
    .filter((t) => t.status !== 'completed')
    .sort((a, b) => {
      if (a.dueDate !== b.dueDate) return a.dueDate.localeCompare(b.dueDate);
      return (b.weightagePercent || 0) - (a.weightagePercent || 0);
    });

  if (pending.length === 0) return [];

  const maxTasksPerDay = Math.max(1, Math.min(4, Math.floor((dailyFocusGoalMinutes || 180) / 60)));
  const dayLoads: Record<string, number> = {};
  const recs: AIRebalanceRecommendation[] = [];

  for (const task of pending) {
    const targetBase = task.dueDate < currentDate ? currentDate : task.dueDate;
    let chosenDate = targetBase;
    const currentLoad = dayLoads[chosenDate] || 0;

    if (task.dueDate < currentDate || currentLoad >= maxTasksPerDay) {
      // Find earliest day >= currentDate with load < maxTasksPerDay
      let offset = 0;
      while (offset < 21) {
        const candidate = addDaysISO(currentDate, offset);
        if ((dayLoads[candidate] || 0) < maxTasksPerDay) {
          chosenDate = candidate;
          break;
        }
        offset += 1;
      }
    }

    dayLoads[chosenDate] = (dayLoads[chosenDate] || 0) + 1;

    if (chosenDate !== task.dueDate) {
      const reason =
        task.dueDate < currentDate
          ? language === 'bn'
            ? 'মেয়াদ পেরিয়ে যাওয়া কাজটি আজকের ও আসন্ন ফোকাস সময়ে পুনরায় সাজানো হয়েছে।'
            : 'Rescheduled overdue task into your earliest available focus slot.'
          : language === 'bn'
          ? `এক দিনে অতিরিক্ত চাপ কমাতে এবং ${task.weightagePercent || 10}% ওয়েটেজের কাজে মনোযোগ রাখতে এই দিন নির্ধারণ করা হয়েছে।`
          : `Moved to prevent daily overload and protect focus for ${task.weightagePercent || 10}% grade weightage.`;

      recs.push({
        taskId: task.id,
        suggestedDate: chosenDate,
        reason,
      });
    }
  }

  // If schedule was already balanced, still suggest optimizing highest-weightage task if needed
  if (recs.length === 0 && pending.length > 0) {
    const top = pending[0];
    recs.push({
      taskId: top.id,
      suggestedDate: top.dueDate < currentDate ? currentDate : top.dueDate,
      reason:
        language === 'bn'
          ? 'আপনার বর্তমান রুটিন ভালোভাবে ভারসাম্যপূর্ণ; এটিকে আজকের প্রথম ফোকাস স্লটে রাখুন।'
          : 'Your workload is well-balanced; prioritize this item in your first focus block.',
    });
  }

  return recs.slice(0, 8);
}

export function generateWeeklyInsightsSmart(
  summary: {
    focusMinutes?: number;
    cleanSessions?: number;
    interruptedSessions?: number;
    urgesResisted?: number;
    topDistraction?: string;
    habitCompletionRate?: number;
  },
  language: AppLanguage
): AIWeeklyInsight[] {
  const bn = language === 'bn';
  const focusMin = summary.focusMinutes ?? 0;
  const clean = summary.cleanSessions ?? 0;
  const interrupted = summary.interruptedSessions ?? 0;
  const urges = summary.urgesResisted ?? 0;
  const habitRate = summary.habitCompletionRate ?? 0;
  const topDistraction = summary.topDistraction || 'none';

  const insights: AIWeeklyInsight[] = [];

  if (focusMin < 90) {
    insights.push({
      title: bn ? 'ছোট ২৫ মিনিটের ব্লক দিয়ে গতি বাড়ান' : 'Build Momentum with 25m Blocks',
      action: bn
        ? `এই সপ্তাহে ${focusMin} মিনিট মনোযোগী পড়া হয়েছে। প্রতিদিন সকালে ১টি মাত্র ২৫ মিনিটের ফোকাস সেশন দিয়ে শুরু করুন।`
        : `You logged ${focusMin} clean minutes so far. Anchor every morning with just one 25m Focus block before checking feeds.`,
    });
  } else {
    insights.push({
      title: bn ? 'শক্তিশালী ফোকাস ধারাবাহিকতা' : 'Strong Focus Consistency',
      action: bn
        ? `${clean}টি নিরবচ্ছিন্ন সেশনে মোট ${focusMin} মিনিট সম্পন্ন করেছেন। কঠিন বিষয়গুলো দিনের সবচেয়ে এনার্জিপূর্ণ সময়ে রাখুন।`
        : `You completed ${focusMin} clean minutes across ${clean} sessions. Keep reserving your peak-energy hour for high-weightage tasks.`,
    });
  }

  if (interrupted > 0 || topDistraction !== 'none') {
    const reasonLabel =
      topDistraction === 'social_media'
        ? bn ? 'সোশ্যাল মিডিয়া' : 'social media'
        : topDistraction === 'relationship_chat'
        ? bn ? 'মেসেজিং ও চ্যাট' : 'messaging chats'
        : topDistraction === 'fatigue'
        ? bn ? 'ক্লান্তি' : 'fatigue'
        : bn ? 'বিভিন্ন বাধা' : 'distractions';

    insights.push({
      title: bn ? 'বাধা কমানোর সহজ কৌশল' : 'Trim Your Top Distraction',
      action: bn
        ? `${interrupted}টি সেশনে বিঘ্ন ঘটেছে (মূল কারণ: ${reasonLabel})। সেশন শুরুর আগে ফোন দূরে রাখুন ও অ্যাম্বিয়েন্ট সাউন্ড চালু করুন।`
        : `${interrupted} sessions were interrupted (top trigger: ${reasonLabel}). Place your phone out of reach and toggle Soft Rain or Brown Noise before pressing Play.`,
    });
  } else {
    insights.push({
      title: bn ? 'ডিজিটাল লোভ ও ভারসাম্য রক্ষা' : 'Great Digital Boundary Discipline',
      action: bn
        ? `আপনি ${urges} বার অপ্রয়োজনীয় স্ক্রলিংয়ের লোভ জয় করেছেন। নির্দিষ্ট কানেকশন উইন্ডো বজায় রাখলে ঘুম ও মনোযোগ আরও ভালো থাকবে।`
        : `You resisted ${urges} distraction urges. Keep protecting your evening connection window and sleep cutoff to avoid burnout.`,
    });
  }

  insights.push({
    title: bn
      ? habitRate >= 60 ? 'অভ্যাস ও লক্ষ্য এগিয়ে নিন' : 'দৈনিক লক্ষ্য সহজ করুন'
      : habitRate >= 60 ? 'Sustain Your Task & Habit Rhythm' : 'Simplify Daily Targets',
    action: bn
      ? `বর্তমান কাজ সম্পন্নের হার ${habitRate}%। বড় অ্যাসাইনমেন্টগুলো ২–৩টি ছোট সাব-টাস্কে ভাগ করে প্রথম ধাপেই ৫ মিনিটের টাইমার চালান।`
      : `Your completion rate is ${habitRate}%. Split heavy assignments into 2–3 tiny subtasks and pair the first step with a 5m Quick Start.`,
  });

  return insights;
}

export function generateFlashcardsSmart(
  title: string,
  content: string,
  language: AppLanguage
): GeneratedFlashcard[] {
  const bn = language === 'bn';
  const lines = content
    .split(/\r?\n/)
    .map((l) => l.replace(/^[\s#*\-•]+/, '').trim())
    .filter((l) => l.length >= 6);

  const cards: GeneratedFlashcard[] = [];
  const seen = new Set<string>();

  const pushCard = (front: string, back: string) => {
    const f = front.trim();
    const b = back.trim();
    if (!f || !b || seen.has(f.toLowerCase())) return;
    seen.add(f.toLowerCase());
    cards.push({ front: f, back: b });
  };

  for (const line of lines) {
    if (cards.length >= 8) break;

    // Pattern 1: "Term: Definition" or "Term — Definition" or "Term - Definition"
    const sepMatch = line.match(/^([^:—\-]{3,65})\s*[:—\-]\s+(.{6,})$/);
    if (sepMatch) {
      const term = sepMatch[1].trim();
      const def = sepMatch[2].trim();
      pushCard(
        bn ? `${term} কী / বলতে কী বোঝায়?` : `What is ${term}?`,
        def
      );
      continue;
    }

    // Pattern 2: Formula with "="
    const eqMatch = line.match(/^([^=]{2,40})\s*=\s*(.{3,})$/);
    if (eqMatch) {
      pushCard(
        bn ? `${eqMatch[1].trim()} এর সূত্রটি লিখুন:` : `Formula for ${eqMatch[1].trim()}:`,
        `${eqMatch[1].trim()} = ${eqMatch[2].trim()}`
      );
      continue;
    }

    // Pattern 3: "X is/are/means Y"
    const defMatch = line.match(/^([A-Z][\w\s]{2,40}?)\s+(?:is|are|refers to|means)\s+(.{8,})$/i);
    if (defMatch) {
      pushCard(
        bn ? `${defMatch[1].trim()} সম্পর্কে ব্যাখ্যা করুন:` : `Explain ${defMatch[1].trim()}:`,
        `${defMatch[1].trim()} — ${defMatch[2].trim()}`
      );
      continue;
    }
  }

  // Fallback: split sentences into recall prompts
  if (cards.length < 5) {
    const sentences = content
      .split(/(?<=[.?!।])\s+|\r?\n/)
      .map((s) => s.replace(/^[\s#*\-•]+/, '').trim())
      .filter((s) => s.length >= 16);

    for (let i = 0; i < sentences.length && cards.length < 6; i++) {
      const sent = sentences[i];
      const words = sent.split(/\s+/);
      const clue = words.slice(0, Math.min(4, words.length)).join(' ');
      pushCard(
        bn
          ? `${title || 'নোট'} — "${clue}..." অংশটি ব্যাখ্যা করুন`
          : `${title || 'Concept'} — Recall key point starting with "${clue}..."`,
        sent
      );
    }
  }

  // Ultimate topic fallback if note only had a short title
  if (cards.length === 0) {
    const topic = title.trim() || (bn ? 'অধ্যয়ন বিষয়' : 'Study Topic');
    pushCard(
      bn ? `${topic}-এর মূল ধারণা ও সংজ্ঞা কী?` : `What is the core definition of ${topic}?`,
      content.trim() || (bn ? `${topic} সম্পর্কে মূল সংজ্ঞা নিজের ভাষায় লিখুন।` : `Summarize the core principle of ${topic} in your own words.`)
    );
    pushCard(
      bn ? `${topic} বাস্তবে বা পরীক্ষায় কীভাবে ব্যবহৃত হয়?` : `How is ${topic} applied in practice or exams?`,
      bn ? 'একটি উদাহরণ বা সমস্যার ধাপ মনে করে উত্তর মিলিয়ে নিন।' : 'Recall one concrete example, formula, or edge case.'
    );
  }

  return cards.slice(0, 8);
}
