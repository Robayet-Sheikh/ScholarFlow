import React from 'react';
import { motion } from 'motion/react';

export const EmptyDeskIllustration: React.FC<{ className?: string }> = ({ className = 'w-28 h-28' }) => (
  <svg viewBox="0 0 140 120" fill="none" className={className} aria-hidden="true">
    <defs>
      <linearGradient id="illuSky" x1="0" y1="0" x2="140" y2="120" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#60A5FA" stopOpacity="0.22" />
        <stop offset="100%" stopColor="#A855F7" stopOpacity="0.22" />
      </linearGradient>
    </defs>
    <circle cx="70" cy="60" r="48" fill="url(#illuSky)" />
    <rect x="26" y="76" width="88" height="8" rx="4" fill="#6366F1" fillOpacity="0.28" />
    <rect x="38" y="42" width="42" height="34" rx="6" fill="#FFFFFF" stroke="#6366F1" strokeWidth="2.5" />
    <line x1="46" y1="53" x2="72" y2="53" stroke="#94A3B8" strokeWidth="2.5" strokeLinecap="round" />
    <line x1="46" y1="62" x2="66" y2="62" stroke="#CBD5E1" strokeWidth="2.5" strokeLinecap="round" />
    <circle cx="94" cy="62" r="11" fill="#10B981" fillOpacity="0.2" stroke="#10B981" strokeWidth="2.5" />
    <path d="M89.5 62L92.5 65L98.5 59" stroke="#10B981" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export const EmptyCardsIllustration: React.FC<{ className?: string }> = ({ className = 'w-28 h-28' }) => (
  <svg viewBox="0 0 140 120" fill="none" className={className} aria-hidden="true">
    <circle cx="70" cy="60" r="46" fill="#10B981" fillOpacity="0.12" />
    <rect
      x="32"
      y="38"
      width="58"
      height="42"
      rx="8"
      transform="rotate(-8 32 38)"
      fill="#EDE9FE"
      stroke="#8B5CF6"
      strokeWidth="2.5"
    />
    <rect x="46" y="42" width="60" height="44" rx="8" fill="#FFFFFF" stroke="#10B981" strokeWidth="2.5" />
    <line x1="57" y1="58" x2="95" y2="58" stroke="#10B981" strokeWidth="2.5" strokeLinecap="round" />
    <line x1="57" y1="68" x2="84" y2="68" stroke="#94A3B8" strokeWidth="2.5" strokeLinecap="round" />
  </svg>
);

export const AudioEqualizerBars: React.FC<{ active: boolean }> = ({ active }) => {
  const heights = [10, 18, 13, 20, 11];
  return (
    <div className="flex items-end gap-1 h-5" aria-hidden="true">
      {heights.map((h, i) => (
        <motion.span
          key={i}
          className="w-1 rounded-full bg-gradient-to-t from-sky-400 to-violet-400"
          animate={
            active
              ? { height: [6, h, 8, Math.max(8, h - 4), 6] }
              : { height: 5 }
          }
          transition={
            active
              ? {
                  duration: 0.9 + i * 0.14,
                  repeat: Infinity,
                  ease: 'easeInOut',
                }
              : { duration: 0.2 }
          }
        />
      ))}
    </div>
  );
};
