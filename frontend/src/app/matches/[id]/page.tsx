'use client';

import { useCallback, useEffect, useState, Suspense } from 'react';
import { useParams, useSearchParams } from 'next/navigation';
import { LayoutDashboard, MessageSquareText, Table2, Target, Users, Sparkles } from 'lucide-react';
import { api } from '@/lib/api';
import { ChatMessageItem, LeaderboardEntry, MatchDetail, PredictionItem } from '@/lib/types';
import { useMatchSocket } from '@/lib/useMatchSocket';
import { useAuth } from '@/components/Providers';
import { LiveScoreboard } from '@/components/LiveScoreboard';
import { MatchCharts } from '@/components/MatchCharts';
import { CommentaryFeed } from '@/components/CommentaryFeed';
import { ScorecardView } from '@/components/ScorecardView';
import { PredictionsPanel } from '@/components/PredictionsPanel';
import { LeaderboardView } from '@/components/LeaderboardView';
import { FanChat } from '@/components/FanChat';
import { AskAiPanel } from '@/components/AskAiPanel';

type TabKey = 'overview' | 'commentary' | 'scorecard' | 'predictions' | 'fanzone' | 'ai';

const TABS: Array<{ key: TabKey; label: string; Icon: typeof LayoutDashboard }> = [
  { key: 'overview', label: 'Overview', Icon: LayoutDashboard },
  { key: 'commentary', label: 'Commentary', Icon: MessageSquareText },
  { key: 'scorecard', label: 'Scorecard', Icon: Table2 },
  { key: 'predictions', label: 'Predictions', Icon: Target },
  { key: 'fanzone', label: 'Fan Zone', Icon: Users },
  { key: 'ai', label: 'AI Assistant', Icon: Sparkles },
];

function MatchCentreInner() {
  const params = useParams();
  const searchParams = useSearchParams();
  const matchId = String(params.id || 'demo');
  const initialTab = (searchParams.get('tab') as TabKey) || 'overview';
  const [activeTab, setActiveTab] = useState<TabKey>(
    TABS.some((t) => t.key === initialTab) ? initialTab : 'overview'
  );

  const { token } = useAuth();
  const [match, setMatch] = useState<MatchDetail | null>(null);
  const [chat, setChat] = useState<ChatMessageItem[]>([]);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [predictions, setPredictions] = useState<PredictionItem[]>([]);
  const [loading, setLoading] = useState(true);

  const loadMatch = useCallback(async () => {
    const [detail, chatRes, lbRes] = await Promise.all([
      api.getMatch(matchId),
      api.getChat(matchId),
      api.getLeaderboard(matchId),
    ]);
    setMatch(detail);
    setChat(chatRes.messages);
    setLeaderboard(lbRes.leaderboard);
    setLoading(false);
  }, [matchId]);

  const loadPredictions = useCallback(async () => {
    if (!token) {
      setPredictions([]);
      return;
    }
    try {
      const res = await api.getPredictions(matchId, token);
      setPredictions(res.predictions);
    } catch {
      // Ignore unauthorized
    }
  }, [matchId, token]);

  useEffect(() => {
    void loadMatch();
  }, [loadMatch]);

  useEffect(() => {
    void loadPredictions();
  }, [loadPredictions]);

  const { status: socketStatus } = useMatchSocket({
    matchId,
    initialSeq: match?.lastSeq ?? 0,
    onBall: () => {
      void api.getMatch(matchId).then(setMatch);
    },
    onCommentaryUpdate: (seq, commentary, source) => {
      setMatch((prev) =>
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
    onChat: (msg) => {
      setChat((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
    },
    onPredictionScored: () => {
      void api.getLeaderboard(matchId).then((r) => setLeaderboard(r.leaderboard));
      void loadPredictions();
    },
    onMatchReset: () => {
      void loadMatch();
      void loadPredictions();
    },
  });

  if (loading || !match) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-64 rounded-3xl bg-card/70 border border-slate-800" />
        <div className="h-12 rounded-2xl bg-card/60 border border-slate-800" />
        <div className="h-96 rounded-2xl bg-card/60 border border-slate-800" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <LiveScoreboard match={match} socketStatus={socketStatus} />

      {/* Tab Bar */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none">
        {TABS.map((t) => {
          const active = activeTab === t.key;
          return (
            <button
              key={t.key}
              onClick={() => setActiveTab(t.key)}
              className={`px-4 py-2.5 rounded-xl text-sm font-semibold whitespace-nowrap inline-flex items-center gap-2 border transition ${
                active
                  ? 'bg-accent/15 border-accent/40 text-accent shadow-glow'
                  : 'bg-surface/70 border-slate-800 text-slate-300 hover:text-white hover:border-slate-700'
              }`}
            >
              <t.Icon className="h-4 w-4" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* Tab Views */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          <MatchCharts overSummaries={match.activeInnings?.overSummaries ?? []} />
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 space-y-3">
              <h3 className="font-display font-bold text-base text-white">Latest Deliveries</h3>
              <CommentaryFeed balls={match.recentBalls} maxItems={10} />
            </div>
            <div className="lg:col-span-5">
              <AskAiPanel matchId={match.id} />
            </div>
          </div>
        </div>
      )}

      {activeTab === 'commentary' && <CommentaryFeed balls={match.recentBalls} maxItems={30} />}

      {activeTab === 'scorecard' && <ScorecardView innings={match.innings} />}

      {activeTab === 'predictions' && (
        <div className="space-y-8">
          <PredictionsPanel
            match={match}
            predictions={predictions}
            onSubmitted={() => void loadPredictions()}
          />
          <div>
            <h3 className="font-display font-bold text-lg text-white mb-4">Match Leaderboard</h3>
            <LeaderboardView entries={leaderboard} />
          </div>
        </div>
      )}

      {activeTab === 'fanzone' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-8">
            <FanChat matchId={match.id} messages={chat} />
          </div>
          <div className="lg:col-span-4 space-y-4">
            <div className="glass-card rounded-2xl p-5">
              <h4 className="font-display font-bold text-sm text-white mb-2">Community Rules</h4>
              <ul className="text-xs text-slate-400 space-y-2 list-disc list-inside">
                <li>Real-time moderation blocks abusive or spam messages (HTTP 422).</li>
                <li>Rate limit: maximum 5 messages per 10 seconds per user.</li>
                <li>Keep banter fun and respectful to all fans.</li>
              </ul>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'ai' && <AskAiPanel matchId={match.id} />}
    </div>
  );
}

export default function MatchCentrePage() {
  return (
    <Suspense fallback={<div className="h-96 rounded-2xl bg-card/60 animate-pulse" />}>
      <MatchCentreInner />
    </Suspense>
  );
}
