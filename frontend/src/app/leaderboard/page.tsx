'use client';

import { useEffect, useState } from 'react';
import { Trophy } from 'lucide-react';
import { api } from '@/lib/api';
import { LeaderboardEntry } from '@/lib/types';
import { LeaderboardView } from '@/components/LeaderboardView';

export default function LeaderboardPage() {
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api
      .getLeaderboard('demo')
      .then((res) => setEntries(res.leaderboard))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="space-y-6">
      <div>
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-accent">
          <Trophy className="h-3.5 w-3.5" /> Live Standings
        </span>
        <h1 className="font-display font-black text-3xl text-white mt-1">Prediction Leaderboard</h1>
        <p className="text-sm text-slate-400 mt-1">
          IND vs AUS (demo) · 10 pts for exact bucket · 3 pts for adjacent bucket · Updated after every over.
        </p>
      </div>

      {loading ? (
        <div className="h-72 rounded-2xl bg-card/60 animate-pulse" />
      ) : (
        <LeaderboardView entries={entries} />
      )}
    </div>
  );
}
