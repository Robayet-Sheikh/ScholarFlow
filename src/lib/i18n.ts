import type { AppLanguage, AppTab, ThemePreset } from '../types';

export interface BilingualPair {
  en: string;
  bn: string;
}

export const NAV_META: Record<
  AppTab,
  {
    en: { label: string; short: string; hint: string };
    bn: { label: string; short: string; hint: string };
  }
> = {
  today: {
    en: { label: 'Today', short: 'Today', hint: 'Daily summary' },
    bn: { label: 'আজকের পাতা', short: 'আজ', hint: 'দৈনিক সারসংক্ষেপ' },
  },
  todo: {
    en: { label: 'To-Do', short: 'To-Do', hint: 'Tasks & deadlines' },
    bn: { label: 'টু-ডু লিস্ট', short: 'টু-ডু', hint: 'কাজ ও ডেডলাইন' },
  },
  focus: {
    en: { label: 'Focus', short: 'Focus', hint: 'Timer & balance' },
    bn: { label: 'ফোকাস', short: 'ফোকাস', hint: 'টাইমার ও মনোযোগ' },
  },
  lab: {
    en: { label: 'Study Lab', short: 'Lab', hint: 'Notes & 3D cards' },
    bn: { label: 'স্টাডি ল্যাব', short: 'ল্যাব', hint: 'নোট ও কার্ড' },
  },
  hub: {
    en: { label: 'Campus Hub', short: 'Hub', hint: 'Routine, CGPA & stats' },
    bn: { label: 'ক্যাম্পাস হাব', short: 'হাব', hint: 'রুটিন, সিজিপিএ ও স্ট্যাটস' },
  },
};

export const THEME_OPTIONS: Array<{
  id: ThemePreset;
  en: string;
  bn: string;
  swatch: string;
  canvasLight: string;
  canvasDark: string;
}> = [
  {
    id: 'indigo',
    en: 'Indigo Scholar',
    bn: 'নীল স্কলার',
    swatch: 'from-blue-600 to-indigo-600',
    canvasLight: 'from-slate-50 via-blue-50/40 to-indigo-50/60',
    canvasDark: 'dark:from-[#070B16] dark:via-[#0B1224] dark:to-[#101935]',
  },
  {
    id: 'emerald',
    en: 'Forest Library',
    bn: 'সবুজ লাইব্রেরি',
    swatch: 'from-emerald-500 to-teal-600',
    canvasLight: 'from-emerald-50/45 via-slate-50 to-teal-50/55',
    canvasDark: 'dark:from-[#061310] dark:via-[#091916] dark:to-[#0C211D]',
  },
  {
    id: 'coral',
    en: 'Sunset Focus',
    bn: 'সন্ধ্যা ফোকাস',
    swatch: 'from-rose-500 to-amber-500',
    canvasLight: 'from-amber-50/45 via-slate-50 to-rose-50/40',
    canvasDark: 'dark:from-[#160B12] dark:via-[#1B1018] dark:to-[#1E130F]',
  },
  {
    id: 'midnight',
    en: 'Violet Deep',
    bn: 'বেগুনি ডিপ',
    swatch: 'from-violet-600 to-fuchsia-600',
    canvasLight: 'from-violet-50/50 via-slate-50 to-fuchsia-50/45',
    canvasDark: 'dark:from-[#0B0718] dark:via-[#120C24] dark:to-[#180E2E]',
  },
];

export const AWAY_TEMPLATES: Array<{ id: string; labelEn: string; labelBn: string; en: string; bn: string }> = [
  {
    id: 'deep_study',
    labelEn: 'Deep Study',
    labelBn: 'গভীর পড়াশোনা',
    en: 'In a deep study block right now — I will reply during my scheduled break.',
    bn: 'আমি এখন গভীর মনোযোগে পড়ছি — বিরতির সময় মেসেজের উত্তর দেব।',
  },
  {
    id: 'exam_prep',
    labelEn: 'Exam Mode',
    labelBn: 'পরীক্ষার প্রস্তুতি',
    en: 'Phone is on Focus Shield for exam prep. Free to talk during my evening connection window!',
    bn: 'পরীক্ষার প্রস্তুতির জন্য ফোন ফোকাস শিল্ডে আছে। রাতের নির্দিষ্ট সময়ে ফ্রি হয়ে কথা বলব!',
  },
  {
    id: 'assignment',
    labelEn: 'Deadline Sprint',
    labelBn: 'অ্যাসাইনমেন্ট শেষ করছি',
    en: 'Finishing an urgent assignment right now so we can chat worry-free later.',
    bn: 'জরুরি অ্যাসাইনমেন্ট শেষ করছি, যেন পরে চিন্তামুক্ত হয়ে গল্প করতে পারি।',
  },
];

export const QUICK_NUDGES: Array<{ en: string; bn: string }> = [
  {
    en: 'Put the phone away — 15 mins left in our sprint!',
    bn: 'ফোন দূরে রাখো — সেশন শেষ হতে আর ১৫ মিনিট বাকি!',
  },
  {
    en: 'Drink water, stretch, and keep focusing!',
    bn: 'পানি খাও, একটু সোজা হয়ে বসো এবং মনোযোগ ধরে রাখো!',
  },
  {
    en: 'Stay off Reels & Shorts — future you will thank you!',
    bn: 'রিলস ও শর্টস এড়িয়ে চলো — তোমার ভবিষ্যৎ তোমাকে ধন্যবাদ দেবে!',
  },
];

export function t(lang: AppLanguage, en: string, bn: string): string {
  return lang === 'bn' ? bn : en;
}
