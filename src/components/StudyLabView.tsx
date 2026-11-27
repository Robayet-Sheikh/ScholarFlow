import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  AlertCircle,
  BookOpen,
  Check,
  Edit3,
  Eye,
  Layers,
  Loader2,
  Plus,
  RotateCw,
  Save,
  Shuffle,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { EmptyCardsIllustration } from './Illustrations';
import { MarkdownPreview } from './MarkdownPreview';
import { t } from '../lib/i18n';
import { generateFlashcardsSmart } from '../lib/smartEngine';
import type { AppLanguage, FlashcardItem, StudyNote } from '../types';

interface StudyLabViewProps {
  language: AppLanguage;
  notes: StudyNote[];
  onSaveNote: (
    note: Omit<StudyNote, 'id' | 'uid' | 'createdAt' | 'updatedAt'> & { id?: string }
  ) => Promise<string>;
  onDeleteNote: (noteId: string) => Promise<void>;
}

const DECK_COLORS = [
  'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/80 dark:text-emerald-300',
  'bg-sky-100 text-sky-700 dark:bg-sky-950/80 dark:text-sky-300',
  'bg-violet-100 text-violet-700 dark:bg-violet-950/80 dark:text-violet-300',
  'bg-amber-100 text-amber-700 dark:bg-amber-950/80 dark:text-amber-300',
  'bg-rose-100 text-rose-700 dark:bg-rose-950/80 dark:text-rose-300',
];

export const StudyLabView: React.FC<StudyLabViewProps> = ({
  language,
  notes,
  onSaveNote,
  onDeleteNote,
}) => {
  const [selectedId, setSelectedId] = useState<string | null>(notes[0]?.id ?? null);
  const [courseFilter, setCourseFilter] = useState<string>('ALL');
  const [mode, setMode] = useState<'notes' | 'flashcards'>('notes');
  const [previewMarkdown, setPreviewMarkdown] = useState(false);
  const [bannerFailed, setBannerFailed] = useState(false);

  const activeNote = notes.find((n) => n.id === selectedId) ?? null;

  const [title, setTitle] = useState('');
  const [courseCode, setCourseCode] = useState('');
  const [content, setContent] = useState('');
  const [flashcards, setFlashcards] = useState<FlashcardItem[]>([]);
  const [savedNotice, setSavedNotice] = useState(false);

  const [newFront, setNewFront] = useState('');
  const [newBack, setNewBack] = useState('');
  const [cardIndex, setCardIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [weakOnly, setWeakOnly] = useState(false);
  const [quizKnown, setQuizKnown] = useState(0);
  const [quizReview, setQuizReview] = useState(0);

  const [aiGenerating, setAiGenerating] = useState(false);
  const [aiError, setAiError] = useState('');

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    if (activeNote) {
      setTitle(activeNote.title);
      setCourseCode(activeNote.courseCode);
      setContent(activeNote.content);
      setFlashcards(activeNote.flashcards || []);
      setCardIndex(0);
      setFlipped(false);
    } else {
      setTitle('');
      setCourseCode('');
      setContent('');
      setFlashcards([]);
    }
  }, [activeNote?.id]);

  const uniqueCourses = useMemo(() => {
    const set = new Set<string>();
    notes.forEach((n) => {
      if (n.courseCode?.trim()) set.add(n.courseCode.trim().toUpperCase());
    });
    return Array.from(set);
  }, [notes]);

  const filteredNotes = useMemo(() => {
    if (courseFilter === 'ALL') return notes;
    return notes.filter((n) => (n.courseCode || '').trim().toUpperCase() === courseFilter);
  }, [notes, courseFilter]);

  const deckCards = useMemo(() => {
    const list = weakOnly ? flashcards.filter((c) => c.weak) : flashcards;
    return list;
  }, [flashcards, weakOnly]);

  useEffect(() => {
    if (cardIndex >= deckCards.length && deckCards.length > 0) {
      setCardIndex(0);
      setFlipped(false);
    }
  }, [deckCards.length, cardIndex]);

  const persistFlashcards = async (nextCards: FlashcardItem[]) => {
    setFlashcards(nextCards);
    if (activeNote) {
      await onSaveNote({
        id: activeNote.id,
        title: title || activeNote.title,
        courseCode: courseCode || activeNote.courseCode,
        content,
        flashcards: nextCards,
      });
    }
  };

  const handleCreateNew = async () => {
    const id = await onSaveNote({
      title: t(language, 'New Study Note', 'নতুন স্টাডি নোট'),
      courseCode: courseFilter !== 'ALL' ? courseFilter : 'COURSE',
      content: '',
      flashcards: [],
    });
    setSelectedId(id);
    setMode('notes');
    setPreviewMarkdown(false);
  };

  const handleSave = async () => {
    const id = await onSaveNote({
      id: activeNote?.id,
      title: title || t(language, 'Untitled Note', 'শিরোনামহীন নোট'),
      courseCode: courseCode || 'GEN',
      content,
      flashcards,
    });
    setSelectedId(id);
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 1800);
  };

  const insertMarkdown = (prefix: string, suffix = '') => {
    const el = textareaRef.current;
    if (!el) {
      setContent((prev) => `${prev}${prev && !prev.endsWith('\n') ? '\n' : ''}${prefix}${suffix}`);
      return;
    }
    const start = el.selectionStart ?? content.length;
    const end = el.selectionEnd ?? content.length;
    const selected = content.slice(start, end) || (suffix ? 'text' : '');
    const next = `${content.slice(0, start)}${prefix}${selected}${suffix}${content.slice(end)}`;
    setContent(next);
    requestAnimationFrame(() => {
      el.focus();
      const cursor = start + prefix.length + selected.length;
      el.setSelectionRange(cursor, cursor);
    });
  };

  const handleAddFlashcard = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFront.trim() || !newBack.trim()) return;
    const nextCards: FlashcardItem[] = [
      ...flashcards,
      {
        id: `fc_${Date.now()}`,
        front: newFront.trim(),
        back: newBack.trim(),
        mastered: false,
        weak: false,
      },
    ];
    setNewFront('');
    setNewBack('');
    await persistFlashcards(nextCards);
  };

  const handleGenerateAIFlashcards = async () => {
    setAiError('');
    if (!content.trim() && !title.trim()) {
      setAiError(
        t(
          language,
          'Write some lecture notes or a topic title first so cards can be built.',
          'কার্ড তৈরি করতে আগে নোট বা টপিকের নাম লিখুন।'
        )
      );
      return;
    }
    setAiGenerating(true);
    try {
      let rawList: Array<{ front?: string; back?: string }> = [];
      try {
        const res = await fetch('/api/ai/flashcards', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            title: title || 'Lecture Notes',
            content: content || title,
            language,
          }),
        });
        const data = await res.json();
        const serverCards = Array.isArray(data.cards)
          ? data.cards
          : Array.isArray(data.flashcards)
          ? data.flashcards
          : [];
        if (res.ok && serverCards.length > 0) {
          rawList = serverCards;
        } else {
          rawList = generateFlashcardsSmart(title || 'Lecture Notes', content || title, language);
        }
      } catch {
        rawList = generateFlashcardsSmart(title || 'Lecture Notes', content || title, language);
      }

      const valid: FlashcardItem[] = rawList
        .map((c, idx) => ({
          id: `fc_ai_${Date.now()}_${idx}`,
          front: String(c.front || '').trim(),
          back: String(c.back || '').trim(),
          mastered: false,
          weak: false,
        }))
        .filter((c) => c.front && c.back);

      if (valid.length === 0) {
        throw new Error(t(language, 'No flashcards were returned.', 'কোনো ফ্ল্যাশকার্ড পাওয়া যায়নি।'));
      }
      const merged = [...flashcards, ...valid].slice(0, 30);
      await persistFlashcards(merged);
      setMode('flashcards');
      setWeakOnly(false);
      setCardIndex(Math.max(0, flashcards.length));
      setFlipped(false);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Unable to generate flashcards.');
    } finally {
      setAiGenerating(false);
    }
  };

  const handleToggleMastered = async (cardId: string) => {
    const nextCards = flashcards.map((c) =>
      c.id === cardId ? { ...c, mastered: !c.mastered, weak: !c.mastered ? false : c.weak } : c
    );
    await persistFlashcards(nextCards);
  };

  const handleToggleWeak = async (cardId: string) => {
    const nextCards = flashcards.map((c) =>
      c.id === cardId ? { ...c, weak: !c.weak } : c
    );
    await persistFlashcards(nextCards);
  };

  const handleShuffleDeck = () => {
    if (flashcards.length < 2) return;
    const copy = [...flashcards];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    setFlashcards(copy);
    setCardIndex(0);
    setFlipped(false);
  };

  const handleQuizScore = async (known: boolean) => {
    if (!currentCard) return;
    if (known) {
      setQuizKnown((k) => k + 1);
      if (!currentCard.mastered || currentCard.weak) {
        const nextCards = flashcards.map((c) =>
          c.id === currentCard.id ? { ...c, mastered: true, weak: false } : c
        );
        await persistFlashcards(nextCards);
      }
    } else {
      setQuizReview((r) => r + 1);
      if (!currentCard.weak) {
        const nextCards = flashcards.map((c) =>
          c.id === currentCard.id ? { ...c, weak: true, mastered: false } : c
        );
        await persistFlashcards(nextCards);
      }
    }
    if (deckCards.length > 1) {
      setCardIndex((i) => (i + 1) % deckCards.length);
    }
    setFlipped(false);
  };

  const currentCard = deckCards[cardIndex] ?? null;
  const weakCount = flashcards.filter((c) => c.weak).length;

  return (
    <div className="space-y-5">
      {/* Compact Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="w-10 h-10 rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white flex items-center justify-center shadow-sm shrink-0">
            <BookOpen className="w-5 h-5" />
          </span>
          <div>
            <h1 className="text-2xl font-extrabold text-slate-900 dark:text-slate-50">
              {t(language, 'Study Lab', 'স্টাডি ল্যাব')}
            </h1>
            <p className="text-xs font-mono text-slate-500 dark:text-slate-400">
              {notes.length} {t(language, 'decks', 'ডেক')} ·{' '}
              {notes.reduce((sum, n) => sum + (n.flashcards?.length || 0), 0)}{' '}
              {t(language, 'cards', 'কার্ড')}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button onClick={handleCreateNew} className="btn-emerald !px-4 !py-2 !text-xs min-h-[40px]">
            <Plus className="w-4 h-4" />
            <span>{t(language, 'New Note', 'নতুন নোট')}</span>
          </button>
          <button
            onClick={handleGenerateAIFlashcards}
            disabled={aiGenerating}
            className="btn-violet !px-4 !py-2 !text-xs min-h-[40px]"
          >
            {aiGenerating ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Sparkles className="w-3.5 h-3.5" />
            )}
            <span>{t(language, 'AI Cards', 'এআই কার্ড')}</span>
          </button>
        </div>
      </div>

      {/* Course Filter Strip */}
      {uniqueCourses.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => setCourseFilter('ALL')}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              courseFilter === 'ALL'
                ? 'bg-emerald-600 text-white shadow-sm'
                : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-800 hover:border-emerald-400'
            }`}
          >
            {t(language, 'All Courses', 'সব কোর্স')} ({notes.length})
          </button>
          {uniqueCourses.map((code) => (
            <button
              key={code}
              onClick={() => setCourseFilter(code)}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-mono font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                courseFilter === code
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-800 hover:border-emerald-400'
              }`}
            >
              {code}
            </button>
          ))}
        </div>
      )}

      {aiError && (
        <div className="rounded-xl border border-rose-300 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 px-4 py-3 text-xs font-medium text-rose-700 dark:text-rose-300">
          {aiError}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Sidebar: Note Decks */}
        <aside className="lg:col-span-4 surface-card border-t-4 border-t-emerald-500 divide-y divide-slate-100 dark:divide-slate-800 overflow-hidden">
          {filteredNotes.length === 0 ? (
            <div className="p-8 flex flex-col items-center text-center space-y-2">
              <EmptyCardsIllustration className="w-24 h-24" />
              <p className="text-sm font-bold text-slate-700 dark:text-slate-300">
                {t(language, 'No study decks yet', 'এখনো কোনো স্টাডি ডেক নেই')}
              </p>
              <p className="text-xs text-slate-500">
                {t(
                  language,
                  'Create a note to start taking lecture notes.',
                  'লেকচার নোট লিখতে একটি নতুন নোট তৈরি করুন।'
                )}
              </p>
            </div>
          ) : (
            filteredNotes.map((note, idx) => {
              const isSelected = selectedId === note.id;
              const chipClass = DECK_COLORS[idx % DECK_COLORS.length];
              return (
                <div
                  key={note.id}
                  className={`p-4 flex items-center justify-between gap-2 cursor-pointer transition-all ${
                    isSelected
                      ? 'bg-gradient-to-r from-emerald-50 to-teal-50/70 dark:from-emerald-950/45 dark:to-teal-950/25 ring-1 ring-inset ring-emerald-300/70 dark:ring-emerald-700/60'
                      : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                  }`}
                  onClick={() => setSelectedId(note.id)}
                >
                  <div className="min-w-0 space-y-1">
                    <p className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                      {note.title}
                    </p>
                    <div className="flex items-center gap-2 text-xs">
                      <span className={`px-2 py-0.5 rounded-md font-mono font-bold ${chipClass}`}>
                        {note.courseCode}
                      </span>
                      <span className="text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                        {(note.flashcards || []).length} {t(language, 'cards', 'কার্ড')}
                      </span>
                    </div>
                  </div>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      onDeleteNote(note.id);
                      if (selectedId === note.id) setSelectedId(null);
                    }}
                    className="p-2 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer shrink-0"
                    aria-label={t(language, 'Delete note', 'নোট মুছুন')}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              );
            })
          )}
        </aside>

        {/* Main Editor / 3D Flashcard Drill */}
        <section className="lg:col-span-8 surface-card border-t-4 border-t-teal-500 p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="relative flex items-center gap-1.5 p-1.5 bg-slate-100 dark:bg-slate-800/80 rounded-xl border border-slate-200 dark:border-slate-700">
              {(['notes', 'flashcards'] as const).map((tab) => {
                const active = mode === tab;
                return (
                  <button
                    key={tab}
                    onClick={() => setMode(tab)}
                    className={`relative z-10 inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      active
                        ? 'text-white'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {active && (
                      <motion.div
                        layoutId="labModePill"
                        transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                        className={`absolute inset-0 rounded-lg shadow-sm -z-10 ${
                          tab === 'notes'
                            ? 'bg-gradient-to-r from-emerald-500 to-teal-600'
                            : 'bg-gradient-to-r from-violet-600 to-purple-600'
                        }`}
                      />
                    )}
                    {tab === 'notes' ? (
                      <>
                        <BookOpen className="w-3.5 h-3.5" />
                        <span>{t(language, 'Markdown Notes', 'মার্কডাউন নোট')}</span>
                      </>
                    ) : (
                      <>
                        <Layers className="w-3.5 h-3.5" />
                        <span>
                          {t(language, 'Flashcards', 'ফ্ল্যাশকার্ড')} ({flashcards.length})
                        </span>
                      </>
                    )}
                  </button>
                );
              })}
            </div>

            <button
              onClick={handleSave}
              className={
                savedNotice ? 'btn-emerald !px-4 !py-2 !text-xs' : 'btn-primary !px-4 !py-2 !text-xs'
              }
            >
              {savedNotice ? <Check className="w-3.5 h-3.5" /> : <Save className="w-3.5 h-3.5" />}
              <span>
                {savedNotice
                  ? t(language, 'Saved Offline & Synced', 'সেভ হয়েছে')
                  : t(language, 'Save Note', 'নোট সেভ')}
              </span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={t(language, 'Note or Deck Title', 'নোট বা ডেকের শিরোনাম')}
              className="sm:col-span-2 rounded-xl border-2 border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2.5 text-sm font-semibold text-slate-900 dark:text-slate-100 focus:outline-none focus:border-emerald-500"
            />
            <input
              type="text"
              value={courseCode}
              onChange={(e) => setCourseCode(e.target.value)}
              placeholder={t(language, 'Course (e.g. CSE 310)', 'কোর্স (যেমন CSE 310)')}
              className="rounded-xl border-2 border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2.5 text-sm font-mono text-slate-900 dark:text-slate-100 focus:outline-none focus:border-emerald-500"
            />
          </div>

          {mode === 'notes' ? (
            <div className="space-y-3">
              {/* Markdown Toolbar & Preview Toggle */}
              <div className="flex flex-wrap items-center justify-between gap-2 pb-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  {[
                    { label: 'H1', prefix: '# ', suffix: '' },
                    { label: 'Bold', prefix: '**', suffix: '**' },
                    { label: 'List', prefix: '- ', suffix: '' },
                    { label: 'Check', prefix: '- [ ] ', suffix: '' },
                    { label: 'Code', prefix: '`', suffix: '`' },
                  ].map((tool) => (
                    <button
                      key={tool.label}
                      type="button"
                      onClick={() => {
                        setPreviewMarkdown(false);
                        insertMarkdown(tool.prefix, tool.suffix);
                      }}
                      className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-emerald-100 dark:hover:bg-emerald-950/60 text-xs font-mono font-bold text-slate-700 dark:text-slate-200 cursor-pointer transition-colors"
                    >
                      {tool.label}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => setPreviewMarkdown((p) => !p)}
                  className="btn-secondary !px-3 !py-1.5 !text-xs"
                >
                  {previewMarkdown ? <Edit3 className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  <span>
                    {previewMarkdown
                      ? t(language, 'Edit Markdown', 'এডিট করুন')
                      : t(language, 'Preview', 'প্রিভিউ')}
                  </span>
                </button>
              </div>

              {previewMarkdown ? (
                <MarkdownPreview
                  content={content}
                  emptyText={t(
                    language,
                    'Nothing written yet. Switch to Edit to capture lecture points.',
                    'এখনো কিছু লেখা হয়নি। এডিট মোডে গিয়ে নোট লিখুন।'
                  )}
                />
              ) : (
                <textarea
                  ref={textareaRef}
                  rows={12}
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                  placeholder={t(
                    language,
                    'Capture lecture key points, formulas, or exam summaries here...',
                    'লেকচারের মূল পয়েন্ট, সূত্র বা পরীক্ষার নোট এখানে লিখুন...'
                  )}
                  className="w-full rounded-xl border-2 border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-4 text-sm font-mono leading-relaxed text-slate-900 dark:text-slate-100 focus:outline-none focus:border-emerald-500"
                />
              )}
            </div>
          ) : (
            <div className="space-y-5">
              {/* Deck Controls: Quiz Score, Weak Filter, Shuffle */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3 text-xs font-mono tabular-nums">
                  <span className="font-bold text-emerald-600 dark:text-emerald-400">
                    {t(language, 'Known', 'পারা হয়েছে')}: {quizKnown}
                  </span>
                  <span className="text-slate-300 dark:text-slate-700">·</span>
                  <span className="font-bold text-amber-600 dark:text-amber-400">
                    {t(language, 'Review Again', 'আবার পড়তে হবে')}: {quizReview}
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={() => {
                      setWeakOnly((w) => !w);
                      setCardIndex(0);
                      setFlipped(false);
                    }}
                    className={
                      weakOnly
                        ? 'btn-amber !px-3 !py-1.5 !text-xs'
                        : 'btn-secondary !px-3 !py-1.5 !text-xs'
                    }
                  >
                    <AlertCircle className="w-3.5 h-3.5" />
                    <span>
                      {t(language, 'Weak Only', 'কঠিন কার্ড')} ({weakCount})
                    </span>
                  </button>
                  <button
                    onClick={handleShuffleDeck}
                    disabled={flashcards.length < 2}
                    className="btn-secondary !px-3 !py-1.5 !text-xs"
                  >
                    <Shuffle className="w-3.5 h-3.5" />
                    <span>{t(language, 'Shuffle', 'শাফল')}</span>
                  </button>
                </div>
              </div>

              {currentCard ? (
                <div className="space-y-4">
                  {/* 3D Flip Card */}
                  <div
                    className="perspective-1000 cursor-pointer select-none"
                    onClick={() => setFlipped((f) => !f)}
                  >
                    <motion.div
                      animate={{ rotateY: flipped ? 180 : 0 }}
                      transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
                      className="relative min-h-[220px] w-full preserve-3d"
                    >
                      {/* Front Face */}
                      <div className="backface-hidden absolute inset-0 rounded-2xl border-2 border-violet-300 dark:border-violet-700 bg-gradient-to-br from-violet-50 via-indigo-50/80 to-white dark:from-violet-950/50 dark:to-slate-900 p-8 flex flex-col items-center justify-center text-center space-y-3 shadow-md">
                        <span className="px-2.5 py-0.5 rounded-md text-[11px] font-mono font-bold bg-violet-200/80 text-violet-800 dark:bg-violet-900 dark:text-violet-200">
                          {t(language, 'PROMPT', 'প্রশ্ন')} · {cardIndex + 1} / {deckCards.length}
                          {currentCard.weak ? ` · ${t(language, 'Weak Topic', 'রিভিশন প্রয়োজন')}` : ''}
                        </span>
                        <p className="text-lg font-bold text-slate-900 dark:text-slate-100 max-w-lg">
                          {currentCard.front}
                        </p>
                        <span className="inline-flex items-center gap-1.5 text-xs font-bold text-indigo-600 dark:text-indigo-400">
                          <RotateCw className="w-3.5 h-3.5" />
                          {t(language, 'Tap card to flip', 'উত্তর দেখতে কার্ডে ট্যাপ করুন')}
                        </span>
                      </div>

                      {/* Back Face */}
                      <div className="backface-hidden rotate-y-180 absolute inset-0 rounded-2xl border-2 border-emerald-300 dark:border-emerald-700 bg-gradient-to-br from-emerald-50 via-teal-50/80 to-white dark:from-emerald-950/50 dark:to-slate-900 p-8 flex flex-col items-center justify-center text-center space-y-3 shadow-md">
                        <span className="px-2.5 py-0.5 rounded-md text-[11px] font-mono font-bold bg-emerald-200/80 text-emerald-800 dark:bg-emerald-900 dark:text-emerald-200">
                          {t(language, 'ANSWER', 'উত্তর')} · {cardIndex + 1} / {deckCards.length}
                        </span>
                        <p className="text-lg font-bold text-slate-900 dark:text-slate-100 max-w-lg">
                          {currentCard.back}
                        </p>
                        <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700 dark:text-emerald-300">
                          <RotateCw className="w-3.5 h-3.5" />
                          {t(language, 'Tap to flip back', 'প্রশ্নে ফিরতে ট্যাপ করুন')}
                        </span>
                      </div>
                    </motion.div>
                  </div>

                  {/* Drill Action Controls */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => {
                          setCardIndex((i) => (i - 1 + deckCards.length) % deckCards.length);
                          setFlipped(false);
                        }}
                        className="btn-secondary !px-3.5 !py-2 !text-xs"
                      >
                        {t(language, 'Previous', 'আগেরটি')}
                      </button>
                      <button
                        onClick={() => {
                          setCardIndex((i) => (i + 1) % deckCards.length);
                          setFlipped(false);
                        }}
                        className="btn-cyan !px-3.5 !py-2 !text-xs"
                      >
                        {t(language, 'Next', 'পরবর্তী')}
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        onClick={() => handleToggleWeak(currentCard.id)}
                        className={
                          currentCard.weak
                            ? 'btn-rose !px-3 !py-2 !text-xs'
                            : 'btn-secondary !px-3 !py-2 !text-xs'
                        }
                      >
                        {currentCard.weak
                          ? t(language, 'Flagged Weak', 'কঠিন চিহ্নিত')
                          : t(language, 'Need Revision', 'রিভিশন মার্ক')}
                      </button>
                      <button
                        onClick={() => handleQuizScore(false)}
                        className="btn-amber !px-3 !py-2 !text-xs"
                      >
                        {t(language, 'Review Again', 'আবার পড়ব')}
                      </button>
                      <button
                        onClick={() => handleQuizScore(true)}
                        className="btn-emerald !px-3 !py-2 !text-xs"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>{t(language, 'Know It', 'পারা হয়েছে')}</span>
                      </button>
                      <button
                        onClick={() => handleToggleMastered(currentCard.id)}
                        className={
                          currentCard.mastered
                            ? 'btn-primary !px-3 !py-2 !text-xs'
                            : 'btn-secondary !px-3 !py-2 !text-xs'
                        }
                      >
                        {currentCard.mastered
                          ? t(language, 'Mastered ✓', 'আয়ত্ত ✓')
                          : t(language, 'Master', 'মাস্টার')}
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="py-6 flex flex-col items-center text-center space-y-3">
                  <EmptyCardsIllustration className="w-24 h-24" />
                  <p className="text-sm text-slate-500 dark:text-slate-400">
                    {weakOnly
                      ? t(
                          language,
                          'No cards are flagged for revision in this deck.',
                          'এই ডেকে রিভিশনের জন্য কোনো কঠিন কার্ড চিহ্নিত নেই।'
                        )
                      : t(
                          language,
                          'Add a flashcard below or click AI Generate Flashcards above.',
                          'নিচে নতুন ফ্ল্যাশকার্ড যোগ করুন অথবা এআই দিয়ে তৈরি করুন।'
                        )}
                  </p>
                </div>
              )}

              <form
                onSubmit={handleAddFlashcard}
                className="pt-4 border-t border-slate-100 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-2 gap-3"
              >
                <input
                  type="text"
                  value={newFront}
                  onChange={(e) => setNewFront(e.target.value)}
                  placeholder={t(language, 'Question / Concept Front', 'প্রশ্ন বা টপিকের সামনে')}
                  className="rounded-xl border-2 border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:border-violet-500 focus:outline-none"
                />
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newBack}
                    onChange={(e) => setNewBack(e.target.value)}
                    placeholder={t(language, 'Answer / Definition Back', 'উত্তর বা সংজ্ঞা')}
                    className="flex-1 rounded-xl border-2 border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:border-violet-500 focus:outline-none"
                  />
                  <button type="submit" className="btn-violet !px-3.5 !py-2 !text-xs">
                    {t(language, 'Add Card', 'কার্ড যোগ')}
                  </button>
                </div>
              </form>
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
