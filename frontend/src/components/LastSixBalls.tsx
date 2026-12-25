'use client';

import { motion } from 'framer-motion';
import { LastSixBall } from '@/lib/types';

export function ballBadgeStyle(label: string, wicket: boolean) {
  if (wicket || label === 'W') {
    return 'bg-danger/20 border-danger/60 text-danger';
  }
  if (label === '6') {
    return 'bg-accent/20 border-accent/60 text-accent shadow-glow';
  }
  if (label === '4') {
    return 'bg-sky-500/20 border-sky-400/60 text-sky-300';
  }
  if (label.startsWith('Wd') || label.startsWith('Nb')) {
    return 'bg-amber-500/20 border-amber-400/50 text-amber-300';
  }
  if (label === '0') {
    return 'bg-slate-800/80 border-slate-700 text-slate-400';
  }
  return 'bg-slate-700/60 border-slate-600 text-slate-100';
}

export function LastSixBalls({ balls }: { balls: LastSixBall[] }) {
  return (
    <div className="flex items-center gap-2 flex-wrap">
      {balls.length === 0 ? (
        <span className="text-xs text-slate-400">Waiting for first delivery...</span>
      ) : (
        balls.map((b) => (
          <motion.span
            key={b.seq}
            initial={{ scale: 0.7, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ type: 'spring', stiffness: 420, damping: 24 }}
            title={`Over ${b.over}.${b.ball}`}
            className={`min-w-[34px] h-[34px] px-2 rounded-full border text-xs font-mono font-bold flex items-center justify-center tabular-nums ${ballBadgeStyle(
              b.label,
              b.wicket
            )}`}
          >
            {b.label}
          </motion.span>
        ))
      )}
    </div>
  );
}
