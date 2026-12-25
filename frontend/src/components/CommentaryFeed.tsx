'use client';

import { motion, AnimatePresence } from 'framer-motion';
import { Sparkles, Cpu } from 'lucide-react';
import { BallEvent } from '@/lib/types';
import { ballBadgeStyle } from './LastSixBalls';

function getBallLabel(b: BallEvent): string {
  if (b.wicket) return 'W';
  if (b.extraType === 'wide') return b.extras > 1 ? `Wd+${b.extras}` : 'Wd';
  if (b.extraType === 'noball') return b.runs > 0 ? `Nb+${b.runs}` : 'Nb';
  if (b.extraType === 'bye') return `B${b.extras}`;
  if (b.extraType === 'legbye') return `LB${b.extras}`;
  return String(b.runs);
}

export function CommentaryFeed({ balls, maxItems = 20 }: { balls: BallEvent[]; maxItems?: number }) {
  const list = balls.slice(0, maxItems);

  if (list.length === 0) {
    return (
      <div className="glass-card rounded-2xl p-8 text-center text-sm text-slate-400">
        No deliveries recorded yet. Waiting for live match action...
      </div>
    );
  }

  return (
    <div className="glass-card rounded-2xl divide-y divide-slate-800/70 overflow-hidden">
      <AnimatePresence initial={false}>
        {list.map((b) => {
          const label = getBallLabel(b);
          const isAi = b.commentarySource === 'ai';
          return (
            <motion.div
              key={b.seq}
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.25 }}
              className="p-4 flex items-start gap-3.5 hover:bg-slate-800/30 transition"
            >
              <div className="flex flex-col items-center gap-1.5 shrink-0 w-12">
                <span className="font-mono text-xs text-slate-400 tabular-nums">
                  {b.over - 1}.{b.ball}
                </span>
                <span
                  className={`min-w-[32px] h-[32px] px-1.5 rounded-full border text-xs font-mono font-bold flex items-center justify-center ${ballBadgeStyle(
                    label,
                    b.wicket
                  )}`}
                >
                  {label}
                </span>
              </div>

              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between gap-2 flex-wrap mb-1">
                  <span className="text-xs font-semibold text-slate-300">
                    {b.bowler} to {b.batter}
                  </span>
                  <div className="flex items-center gap-1.5">
                    {isAi ? (
                      <span className="inline-flex items-center gap-1 text-[10px] px-1.5 py-0.5 rounded bg-violet-500/15 text-violet-300 border border-violet-500/30">
                        <Sparkles className="h-2.5 w-2.5" />
                        AI
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-[10px] px-1.5 py-0.5 rounded bg-slate-800 text-slate-400 border border-slate-700">
                        <Cpu className="h-2.5 w-2.5" />
                        {b.commentarySource === 'pending' ? 'Pending' : 'Template'}
                      </span>
                    )}
                    <span className="text-[10px] font-mono text-slate-500">#{b.seq}</span>
                  </div>
                </div>
                <p className="text-sm text-slate-100 leading-relaxed">{b.commentary}</p>
              </div>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}
