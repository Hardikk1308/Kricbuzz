'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { User, Trophy, Target, CheckCircle2 } from 'lucide-react';
import { useAuth } from '@/components/Providers';
import { api } from '@/lib/api';

export default function ProfilePage() {
  const { user, token, logout, loading } = useAuth();
  const [stats, setStats] = useState<{
    totalPoints: number;
    correctPredictions: number;
    totalPredictions: number;
    accuracy: number;
  } | null>(null);

  useEffect(() => {
    if (!token) return;
    api
      .me(token)
      .then((res) => setStats(res.stats))
      .catch(() => setStats(null));
  }, [token]);

  if (loading) {
    return <div className="h-48 rounded-2xl bg-card/60 animate-pulse" />;
  }

  if (!user) {
    return (
      <div className="max-w-lg mx-auto glass-card rounded-2xl p-8 text-center space-y-4">
        <User className="h-10 w-10 text-slate-500 mx-auto" />
        <h1 className="font-display font-bold text-xl text-white">Not signed in</h1>
        <p className="text-sm text-slate-400">Sign in to view your profile and prediction statistics.</p>
        <Link href="/login" className="inline-block px-5 py-2.5 rounded-xl bg-accent text-canvas font-bold text-sm">
          Log in
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div className="glass-card rounded-3xl p-6 sm:p-8 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="h-16 w-16 rounded-2xl bg-accent/20 border border-accent/40 flex items-center justify-center font-display font-black text-2xl text-accent">
            {user.name.slice(0, 1).toUpperCase()}
          </div>
          <div>
            <h1 className="font-display font-bold text-2xl text-white">{user.name}</h1>
            <p className="text-sm text-slate-400">{user.email}</p>
            <span className="inline-block mt-1.5 text-[11px] uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-surface border border-slate-700 text-slate-200 font-semibold">
              Role: {user.role}
            </span>
          </div>
        </div>
        <button
          onClick={logout}
          className="px-4 py-2 rounded-xl border border-danger/40 bg-danger/10 text-danger text-sm font-semibold hover:bg-danger/20 transition"
        >
          Sign out
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {[
          { label: 'Total Points', value: stats?.totalPoints ?? 0, Icon: Trophy, color: 'text-accent' },
          { label: 'Exact Hits', value: stats?.correctPredictions ?? 0, Icon: CheckCircle2, color: 'text-sky-300' },
          { label: 'Accuracy', value: `${(stats?.accuracy ?? 0).toFixed(1)}%`, Icon: Target, color: 'text-amber-300' },
        ].map((item) => (
          <div key={item.label} className="glass-card rounded-2xl p-5">
            <item.Icon className={`h-5 w-5 ${item.color} mb-2`} />
            <div className="font-mono font-black text-3xl text-white tabular-nums">{item.value}</div>
            <div className="text-xs text-slate-400 mt-1">{item.label}</div>
          </div>
        ))}
      </div>
    </div>
  );
}
