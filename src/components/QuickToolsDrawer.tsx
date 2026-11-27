import React, { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Calculator, Delete, FileEdit, X } from 'lucide-react';
import { evaluateMathExpression } from '../lib/mathEval';
import { t } from '../lib/i18n';
import type { AppLanguage } from '../types';

interface QuickToolsDrawerProps {
  language: AppLanguage;
  open: boolean;
  onClose: () => void;
  scratchpadText: string;
  onChangeScratchpad: (val: string) => void;
}

const CALC_KEYS = [
  '7', '8', '9', '/',
  '4', '5', '6', '*',
  '1', '2', '3', '-',
  '0', '.', '(', '+',
  ')', '^', 'sqrt(', 'pi',
];

export const QuickToolsDrawer: React.FC<QuickToolsDrawerProps> = ({
  language,
  open,
  onClose,
  scratchpadText,
  onChangeScratchpad,
}) => {
  const [tab, setTab] = useState<'calc' | 'pad'>('calc');
  const [expr, setExpr] = useState('');
  const [result, setResult] = useState<string>('0');
  const [calcError, setCalcError] = useState('');

  const handleEvaluate = () => {
    setCalcError('');
    try {
      const val = evaluateMathExpression(expr);
      setResult(String(val));
    } catch (err) {
      setCalcError(err instanceof Error ? err.message : 'Syntax error');
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-slate-950/50 backdrop-blur-xs"
          onClick={onClose}
        >
          <motion.div
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm h-full bg-white dark:bg-slate-900 border-l border-slate-200 dark:border-slate-800 p-5 flex flex-col gap-4 shadow-2xl overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <span className="w-8 h-8 rounded-xl bg-indigo-100 dark:bg-indigo-950 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
                  <Calculator className="w-4 h-4" />
                </span>
                <h2 className="text-base font-extrabold text-slate-900 dark:text-slate-100">
                  {t(language, 'Study Tools', 'স্টাডি টুলস')}
                </h2>
              </div>
              <button
                onClick={onClose}
                className="p-2 rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer min-h-[40px] min-w-[40px] flex items-center justify-center"
                aria-label="Close tools"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-800">
              <button
                onClick={() => setTab('calc')}
                className={`flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  tab === 'calc'
                    ? 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                <Calculator className="w-3.5 h-3.5" />
                <span>{t(language, 'Calculator', 'ক্যালকুলেটর')}</span>
              </button>
              <button
                onClick={() => setTab('pad')}
                className={`flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  tab === 'pad'
                    ? 'bg-gradient-to-r from-emerald-500 to-teal-600 text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                <FileEdit className="w-3.5 h-3.5" />
                <span>{t(language, 'Scratchpad', 'রাফ নোট')}</span>
              </button>
            </div>

            {tab === 'calc' ? (
              <div className="space-y-3">
                <div className="p-4 rounded-2xl bg-slate-900 text-white space-y-2">
                  <input
                    type="text"
                    value={expr}
                    onChange={(e) => setExpr(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleEvaluate();
                    }}
                    placeholder="sqrt(144) + sin(30) * 10"
                    className="w-full bg-transparent text-xs font-mono text-sky-300 focus:outline-none"
                  />
                  <div className="text-right text-2xl font-extrabold font-mono tabular-nums">
                    {result}
                  </div>
                  {calcError && <p className="text-[11px] text-rose-400">{calcError}</p>}
                </div>

                <div className="flex gap-1.5">
                  {['sin(', 'cos(', 'tan(', 'log(', 'ln('].map((fn) => (
                    <button
                      key={fn}
                      onClick={() => setExpr((prev) => prev + fn)}
                      className="flex-1 py-2 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 text-xs font-mono font-bold hover:bg-indigo-100 cursor-pointer"
                    >
                      {fn.replace('(', '')}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-4 gap-2">
                  {CALC_KEYS.map((k) => (
                    <button
                      key={k}
                      onClick={() => setExpr((prev) => prev + k)}
                      className="py-3 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-indigo-50 dark:hover:bg-slate-700 text-sm font-mono font-bold text-slate-900 dark:text-slate-100 active:scale-95 transition-all cursor-pointer"
                    >
                      {k}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-3 gap-2 pt-1">
                  <button
                    onClick={() => {
                      setExpr('');
                      setResult('0');
                      setCalcError('');
                    }}
                    className="btn-rose !py-2.5 !text-xs"
                  >
                    {t(language, 'Clear', 'মুছুন')}
                  </button>
                  <button
                    onClick={() => setExpr((p) => p.slice(0, -1))}
                    className="btn-secondary !py-2.5 !text-xs"
                  >
                    <Delete className="w-3.5 h-3.5" />
                    <span>{t(language, 'Back', 'ব্যাক')}</span>
                  </button>
                  <button onClick={handleEvaluate} className="btn-primary !py-2.5 !text-xs">
                    =
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex-1 flex flex-col gap-3">
                <textarea
                  value={scratchpadText}
                  onChange={(e) => onChangeScratchpad(e.target.value)}
                  placeholder={t(
                    language,
                    'Jot formulas, quick reminders, or rough calculations here. Auto-saved offline...',
                    'এখানে সূত্র বা রাফ নোট লিখুন। এটি অটো-সেভ হয়...'
                  )}
                  className="flex-1 min-h-[300px] w-full rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-4 text-sm font-mono text-slate-900 dark:text-slate-100 focus:border-emerald-500 focus:outline-none"
                />
                <div className="flex justify-between items-center text-xs text-slate-500">
                  <span>{t(language, 'Saved offline', 'অফলাইনে সংরক্ষিত')}</span>
                  <button
                    onClick={() => onChangeScratchpad('')}
                    className="text-rose-600 font-semibold hover:underline cursor-pointer"
                  >
                    {t(language, 'Clear pad', 'খালি করুন')}
                  </button>
                </div>
              </div>
            )}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
