'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Lock, Target, CheckCircle2, Clock } from 'lucide-react';
import { api, ApiError } from '@/lib/api';
import { MatchDetail, PredictionBucket, PredictionItem } from '@/lib/types';
import { useAuth, useToast } from './Providers';

const BUCKETS: Array<{ value: PredictionBucket; label: string; desc: string }> = [
  { value: '0-5', label: '0–5', desc: 'Tight over / Wicket' },
  { value: '6-10', label: '6–10', desc: 'Balanced over' },
  { value: '11+', label: '11+', desc: 'Big hitting over' },
];

interface Props {
  match: MatchDetail;
  predictions: PredictionItem[];
  onSubmitted: () => void;
}

export function PredictionsPanel({ match, predictions, onSubmitted }: Props) {
  const { user, token } = useAuth();
  const { pushToast } = useToast();
  const [selectedBucket, setSelectedBucket] = useState<PredictionBucket>('6-10');
  const [submitting, setSubmitting] = useState(false);

  const targetOver = Math.min(match.totalOvers, match.nextPredictableOver);
  const alreadyPredicted = predictions.find(
    (p) => p.innings === match.currentInnings && p.over === targetOver
  );
  const isOverLocked =
    match.recentBalls.some((b) => b.innings === match.currentInnings && b.over === targetOver) ||
    targetOver < match.currentOverNumber;

  const handleSubmit = async () => {
    if (!token) {
      pushToast('Please sign in to submit predictions.', 'info');
      return;
    }
    setSubmitting(true);
    try {
      await api.createPrediction(
        match.id,
        { innings: match.currentInnings, over: targetOver, bucket: selectedBucket },
        token
      );
      pushToast(`Locked in ${selectedBucket} runs for Over ${targetOver}!`, 'success');
      onSubmitted();
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'Failed to submit prediction';
      pushToast(msg, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="glass-card rounded-2xl p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
          <div>
            <h3 className="font-display font-bold text-lg text-white flex items-center gap-2">
              <Target className="h-5 w-5 text-accent" />
              Predict Over {targetOver} Total
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Innings {match.currentInnings} · Exact = 10 pts · Adjacent = 3 pts · Miss = 0 pts (includes extras)
            </p>
          </div>
          {isOverLocked ? (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-danger/15 border border-danger/40 text-danger text-xs font-semibold">
              <Lock className="h-3.5 w-3.5" /> Locked
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-accent/15 border border-accent/40 text-accent text-xs font-semibold">
              <Clock className="h-3.5 w-3.5" /> Open before first ball
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-5">
          {BUCKETS.map((b) => {
            const active = selectedBucket === b.value;
            return (
              <button
                key={b.value}
                type="button"
                disabled={Boolean(alreadyPredicted) || isOverLocked}
                onClick={() => setSelectedBucket(b.value)}
                className={`p-4 rounded-2xl border text-left transition ${
                  active
                    ? 'bg-accent/15 border-accent text-white shadow-glow'
                    : 'bg-surface/70 border-slate-800 text-slate-300 hover:border-slate-600'
                } disabled:opacity-50 disabled:cursor-not-allowed`}
              >
                <div className="font-display font-black text-2xl tabular-nums">{b.label}</div>
                <div className="text-xs text-slate-400 mt-1">{b.desc}</div>
              </button>
            );
          })}
        </div>

        {!user ? (
          <div className="flex items-center justify-between flex-wrap gap-3 p-4 rounded-xl bg-surface border border-slate-800">
            <span className="text-sm text-slate-300">Sign in to predict overs and climb the leaderboard.</span>
            <Link
              href="/login"
              className="px-4 py-2 rounded-lg bg-accent text-canvas font-semibold text-sm hover:bg-lime-300 transition"
            >
              Log in to Predict
            </Link>
          </div>
        ) : alreadyPredicted ? (
          <div className="flex items-center gap-2.5 p-4 rounded-xl bg-accent/10 border border-accent/30 text-accent text-sm font-medium">
            <CheckCircle2 className="h-5 w-5 shrink-0" />
            You predicted <strong className="font-mono">{alreadyPredicted.bucket}</strong> runs for Innings{' '}
            {alreadyPredicted.innings}, Over {alreadyPredicted.over}. Results post automatically after the over ends.
          </div>
        ) : (
          <button
            onClick={handleSubmit}
            disabled={submitting || isOverLocked}
            className="w-full sm:w-auto px-6 py-3 rounded-xl bg-accent text-canvas font-bold text-sm hover:bg-lime-300 transition disabled:opacity-50 disabled:cursor-not-allowed shadow-glow"
          >
            {submitting
              ? 'Submitting...'
              : isOverLocked
              ? `Over ${targetOver} Locked`
              : `Lock Prediction (${selectedBucket} runs)`}
          </button>
        )}
      </div>

      {/* Previous Predictions */}
      <div className="glass-card rounded-2xl p-5">
        <h4 className="font-display font-semibold text-sm text-white mb-3">Your Prediction History</h4>
        {predictions.length === 0 ? (
          <p className="text-sm text-slate-400">No predictions submitted yet for this match.</p>
        ) : (
          <div className="divide-y divide-slate-800/70">
            {predictions.map((p) => (
              <div key={p.id} className="py-3 flex items-center justify-between gap-3 text-sm">
                <div>
                  <span className="font-semibold text-white">
                    Inn {p.innings} · Over {p.over}
                  </span>
                  <span className="ml-2 text-slate-400">
                    Predicted <strong className="text-slate-200 font-mono">{p.bucket}</strong>
                  </span>
                </div>
                {p.result ? (
                  <div className="flex items-center gap-2.5 font-mono text-xs">
                    <span className="text-slate-400">
                      Actual: {p.result.actualRuns} ({p.result.actualBucket})
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full font-bold ${
                        p.result.outcome === 'exact'
                          ? 'bg-accent/20 text-accent'
                          : p.result.outcome === 'adjacent'
                          ? 'bg-amber-500/20 text-amber-300'
                          : 'bg-slate-800 text-slate-400'
                      }`}
                    >
                      +{p.result.points} pts
                    </span>
                  </div>
                ) : (
                  <span className="text-xs px-2.5 py-0.5 rounded-full bg-sky-500/15 text-sky-300 border border-sky-500/30">
                    Pending
                  </span>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
