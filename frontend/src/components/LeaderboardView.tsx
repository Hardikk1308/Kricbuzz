'use client';

import { Trophy, Award } from 'lucide-react';
import { LeaderboardEntry } from '@/lib/types';

export function LeaderboardView({ entries }: { entries: LeaderboardEntry[] }) {
  if (!entries || entries.length === 0) {
    return (
      <div className="glass-card rounded-2xl p-8 text-center text-sm text-slate-400">
        No scored predictions yet. Be the first fan on the board!
      </div>
    );
  }

  const topThree = entries.slice(0, 3);
  const podiumOrder = [topThree[1], topThree[0], topThree[2]].filter(Boolean);

  return (
    <div className="space-y-6">
      {/* Podium */}
      {topThree.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end">
          {podiumOrder.map((entry) => {
            const isFirst = entry.rank === 1;
            const ring =
              entry.rank === 1
                ? 'border-accent/60 bg-gradient-to-b from-accent/15 to-card shadow-glow'
                : entry.rank === 2
                ? 'border-slate-500/50 bg-card'
                : 'border-amber-700/50 bg-card';
            return (
              <div
                key={entry.userId}
                className={`rounded-2xl border p-5 text-center ${ring} ${
                  isFirst ? 'sm:py-8 order-first sm:order-none' : 'sm:py-6'
                }`}
              >
                <div className="mx-auto h-12 w-12 rounded-full bg-surface border border-slate-700 flex items-center justify-center mb-3">
                  {isFirst ? (
                    <Trophy className="h-6 w-6 text-accent" />
                  ) : (
                    <Award className={`h-5 w-5 ${entry.rank === 2 ? 'text-slate-300' : 'text-amber-500'}`} />
                  )}
                </div>
                <div className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  Rank #{entry.rank}
                </div>
                <div className="font-display font-bold text-lg text-white mt-1 truncate">
                  {entry.username}
                </div>
                <div className="font-mono font-black text-3xl text-accent mt-2 tabular-nums">
                  {entry.totalPoints}
                  <span className="text-xs text-slate-400 font-normal ml-1">pts</span>
                </div>
                <div className="text-xs text-slate-400 mt-1 tabular-nums">
                  {entry.correctPredictions}/{entry.totalPredictions} exact · {entry.accuracy}%
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Full Table */}
      <div className="glass-card rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="text-[11px] uppercase tracking-wider text-slate-400 bg-surface border-b border-slate-800">
              <tr>
                <th className="py-3 px-4">Rank</th>
                <th className="py-3 px-4">Fan</th>
                <th className="py-3 px-4 text-right">Points</th>
                <th className="py-3 px-4 text-right">Correct</th>
                <th className="py-3 px-4 text-right">Accuracy</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {entries.map((entry) => (
                <tr key={entry.userId} className="hover:bg-slate-800/30 transition">
                  <td className="py-3 px-4 font-mono font-bold text-slate-300">#{entry.rank}</td>
                  <td className="py-3 px-4 font-medium text-white">{entry.username}</td>
                  <td className="py-3 px-4 text-right font-mono font-bold text-accent tabular-nums">
                    {entry.totalPoints}
                  </td>
                  <td className="py-3 px-4 text-right font-mono text-slate-300 tabular-nums">
                    {entry.correctPredictions}/{entry.totalPredictions}
                  </td>
                  <td className="py-3 px-4 text-right font-mono text-slate-300 tabular-nums">
                    {entry.accuracy.toFixed(1)}%
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
