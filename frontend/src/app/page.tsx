'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, Calendar, Trophy, MessageSquare, Sparkles, Zap } from 'lucide-react';
import { api } from '@/lib/api';
import { MatchDetail, MatchSummary, LeaderboardEntry } from '@/lib/types';
import { useMatchSocket } from '@/lib/useMatchSocket';
import { LiveScoreboard } from '@/components/LiveScoreboard';
import { CommentaryFeed } from '@/components/CommentaryFeed';

export default function HomePage() {
  const [demoMatch, setDemoMatch] = useState<MatchDetail | null>(null);
  const [upcoming, setUpcoming] = useState<MatchSummary[]>([]);
  const [leaders, setLeaders] = useState<LeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    try {
      const [detail, list, lb] = await Promise.all([
        api.getMatch('demo'),
        api.listMatches(),
        api.getLeaderboard('demo'),
      ]);
      setDemoMatch(detail);
      setUpcoming(list.matches.filter((m) => m.status === 'UPCOMING'));
      setLeaders(lb.leaderboard.slice(0, 3));
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load live match data.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const { status: socketStatus } = useMatchSocket({
    matchId: 'demo',
    initialSeq: demoMatch?.lastSeq ?? 0,
    onBall: () => {
      void loadData();
    },
    onCommentaryUpdate: (seq, commentary, source) => {
      setDemoMatch((prev) =>
        prev
          ? {
              ...prev,
              recentBalls: prev.recentBalls.map((b) =>
                b.seq === seq ? { ...b, commentary, commentarySource: source } : b
              ),
            }
          : prev
      );
    },
    onPredictionScored: () => {
      void api.getLeaderboard('demo').then((res) => setLeaders(res.leaderboard.slice(0, 3)));
    },
    onMatchReset: () => {
      void loadData();
    },
  });

  if (loading) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-72 rounded-3xl bg-card/70 border border-slate-800" />
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 h-80 rounded-2xl bg-card/60 border border-slate-800" />
          <div className="h-80 rounded-2xl bg-card/60 border border-slate-800" />
        </div>
      </div>
    );
  }

  if (error || !demoMatch) {
    return (
      <div className="glass-card rounded-2xl p-8 text-center space-y-3">
        <h2 className="font-display font-bold text-xl text-white">Live Match Unavailable</h2>
        <p className="text-sm text-slate-400">{error || 'Backend server appears offline.'}</p>
        <button
          onClick={() => {
            setLoading(true);
            void loadData();
          }}
          className="px-4 py-2 rounded-lg bg-accent text-canvas font-semibold text-sm"
        >
          Retry
        </button>
      </div>
    );
  }

  const currentOverSummary =
    demoMatch.activeInnings?.overSummaries[demoMatch.activeInnings.overSummaries.length - 1];

  return (
    <div className="space-y-8">
      {/* Hero Live Scoreboard */}
      <LiveScoreboard match={demoMatch} socketStatus={socketStatus} />

      {/* Quick Action Bar */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          {
            href: '/matches/demo?tab=overview',
            title: 'Match Centre',
            desc: 'Live charts & scorecard',
            Icon: Zap,
            accent: 'text-accent',
          },
          {
            href: '/matches/demo?tab=predictions',
            title: 'Predict Over',
            desc: 'Win up to 10 pts/over',
            Icon: Trophy,
            accent: 'text-amber-300',
          },
          {
            href: '/matches/demo?tab=fanzone',
            title: 'Fan Zone',
            desc: 'Moderated live chat',
            Icon: MessageSquare,
            accent: 'text-sky-300',
          },
          {
            href: '/matches/demo?tab=ai',
            title: 'Ask the Match',
            desc: 'Grounded AI answers',
            Icon: Sparkles,
            accent: 'text-violet-300',
          },
        ].map((card) => (
          <Link
            key={card.title}
            href={card.href}
            className="glass-card rounded-2xl p-4 hover:border-accent/40 transition group flex items-center justify-between gap-2"
          >
            <div>
              <card.Icon className={`h-5 w-5 ${card.accent} mb-2`} />
              <div className="font-display font-bold text-sm text-white group-hover:text-accent transition">
                {card.title}
              </div>
              <div className="text-xs text-slate-400">{card.desc}</div>
            </div>
            <ArrowRight className="h-4 w-4 text-slate-500 group-hover:text-accent group-hover:translate-x-0.5 transition shrink-0" />
          </Link>
        ))}
      </div>

      {/* Main Content Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display font-bold text-lg text-white">Recent Ball-by-Ball Commentary</h2>
            <Link
              href="/matches/demo?tab=commentary"
              className="text-xs font-semibold text-accent hover:underline inline-flex items-center gap-1"
            >
              Full commentary <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          <CommentaryFeed balls={demoMatch.recentBalls} maxItems={8} />
        </div>

        <div className="lg:col-span-4 space-y-6">
          {/* Current Over Summary */}
          <div className="glass-card rounded-2xl p-5">
            <h3 className="font-display font-bold text-sm text-white mb-3">Current Over Summary</h3>
            {currentOverSummary ? (
              <div className="space-y-3">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-slate-400">Over {currentOverSummary.over}</span>
                  <span className="font-mono font-bold text-accent tabular-nums">
                    {currentOverSummary.runs} runs · {currentOverSummary.wickets} wkt
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {currentOverSummary.events.map((ev, i) => (
                    <span
                      key={i}
                      className="px-2.5 py-1 rounded-lg bg-surface border border-slate-700 font-mono text-xs font-bold text-slate-200"
                    >
                      {ev}
                    </span>
                  ))}
                </div>
              </div>
            ) : (
              <p className="text-sm text-slate-400">Over not started yet.</p>
            )}
          </div>

          {/* Mini Leaderboard */}
          <div className="glass-card rounded-2xl p-5">
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-display font-bold text-sm text-white flex items-center gap-2">
                <Trophy className="h-4 w-4 text-accent" /> Top Predictors
              </h3>
              <Link href="/leaderboard" className="text-xs text-accent hover:underline">
                View all
              </Link>
            </div>
            {leaders.length === 0 ? (
              <p className="text-sm text-slate-400">No scored predictions yet.</p>
            ) : (
              <div className="space-y-2.5">
                {leaders.map((l) => (
                  <div
                    key={l.userId}
                    className="flex items-center justify-between text-sm py-2 px-3 rounded-xl bg-surface/70 border border-slate-800/80"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="font-mono font-bold text-xs text-slate-400">#{l.rank}</span>
                      <span className="font-medium text-white truncate">{l.username}</span>
                    </div>
                    <span className="font-mono font-bold text-accent tabular-nums">{l.totalPoints} pts</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Upcoming Matches */}
          <div className="glass-card rounded-2xl p-5">
            <h3 className="font-display font-bold text-sm text-white mb-3 flex items-center gap-2">
              <Calendar className="h-4 w-4 text-sky-300" /> Upcoming Matches
            </h3>
            {upcoming.length === 0 ? (
              <p className="text-sm text-slate-400">No upcoming fixtures scheduled right now.</p>
            ) : (
              <div className="space-y-3">
                {upcoming.map((m) => (
                  <div
                    key={m.id}
                    className="p-3.5 rounded-xl bg-surface/70 border border-slate-800 space-y-1"
                  >
                    <div className="text-xs font-semibold text-sky-300 uppercase tracking-wider">
                      {m.format} · Upcoming
                    </div>
                    <div className="font-semibold text-sm text-white">{m.title}</div>
                    <div className="text-xs text-slate-400">{m.venue}</div>
                    <div className="text-[11px] text-slate-500">
                      {new Date(m.startTime).toLocaleDateString(undefined, {
                        weekday: 'short',
                        month: 'short',
                        day: 'numeric',
                      })}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
