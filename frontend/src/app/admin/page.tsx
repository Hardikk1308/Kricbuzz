'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Shield, Play, Square, Zap, Activity, AlertTriangle, Sparkles, RefreshCw } from 'lucide-react';
import { useAuth, useToast } from '@/components/Providers';
import { api, ApiError } from '@/lib/api';
import { AdminStatus } from '@/lib/types';

export default function AdminPage() {
  const { user, token, loading } = useAuth();
  const { pushToast } = useToast();
  const [status, setStatus] = useState<AdminStatus | null>(null);
  const [busy, setBusy] = useState(false);

  const fetchStatus = useCallback(async () => {
    if (!token || user?.role !== 'admin') return;
    try {
      const res = await api.getAdminStatus(token);
      setStatus(res);
    } catch (err) {
      pushToast(err instanceof ApiError ? err.message : 'Failed to load admin telemetry', 'error');
    }
  }, [token, user, pushToast]);

  useEffect(() => {
    void fetchStatus();
    const id = setInterval(() => void fetchStatus(), 4000);
    return () => clearInterval(id);
  }, [fetchStatus]);

  const controlSimulator = async (action: 'start' | 'stop' | 'tick') => {
    if (!token) return;
    setBusy(true);
    try {
      await api.simulate('demo', { action }, token);
      pushToast(`Simulator action "${action}" succeeded`, 'success');
      await fetchStatus();
    } catch (err) {
      pushToast(err instanceof ApiError ? err.message : 'Simulator action failed', 'error');
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return <div className="h-64 rounded-2xl bg-card/60 animate-pulse" />;
  }

  if (!user || user.role !== 'admin') {
    return (
      <div className="max-w-lg mx-auto glass-card rounded-2xl p-8 text-center space-y-4">
        <Shield className="h-10 w-10 text-danger mx-auto" />
        <h1 className="font-display font-bold text-xl text-white">Admin Access Required</h1>
        <p className="text-sm text-slate-400">
          This operations dashboard is restricted to administrator accounts.
        </p>
        <Link href="/login" className="inline-block px-5 py-2.5 rounded-xl bg-accent text-canvas font-bold text-sm">
          Sign in as Admin
        </Link>
      </div>
    );
  }

  const demoRunning = status?.simulator.running.some((r) => r.matchId === 'demo') ?? false;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-amber-300">
            <Shield className="h-3.5 w-3.5" /> Operations Control
          </span>
          <h1 className="font-display font-black text-3xl text-white mt-1">Admin Dashboard</h1>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            onClick={() => void fetchStatus()}
            className="px-3.5 py-2 rounded-xl bg-surface border border-slate-700 text-slate-200 text-xs font-semibold hover:border-slate-500 inline-flex items-center gap-1.5"
          >
            <RefreshCw className="h-3.5 w-3.5" /> Refresh
          </button>
          <button
            disabled={busy || demoRunning}
            onClick={() => void controlSimulator('start')}
            className="px-3.5 py-2 rounded-xl bg-accent text-canvas text-xs font-bold disabled:opacity-40 inline-flex items-center gap-1.5"
          >
            <Play className="h-3.5 w-3.5" /> Start Sim
          </button>
          <button
            disabled={busy || !demoRunning}
            onClick={() => void controlSimulator('stop')}
            className="px-3.5 py-2 rounded-xl bg-danger/20 border border-danger/40 text-danger text-xs font-bold disabled:opacity-40 inline-flex items-center gap-1.5"
          >
            <Square className="h-3.5 w-3.5" /> Stop Sim
          </button>
          <button
            disabled={busy}
            onClick={() => void controlSimulator('tick')}
            className="px-3.5 py-2 rounded-xl bg-sky-500/20 border border-sky-400/40 text-sky-300 text-xs font-bold disabled:opacity-40 inline-flex items-center gap-1.5"
          >
            <Zap className="h-3.5 w-3.5" /> Manual Ball
          </button>
        </div>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Demo Last Seq', value: `#${status?.match?.lastSeq ?? 0}`, sub: demoRunning ? 'Simulator running' : 'Simulator stopped' },
          { label: 'WS Clients', value: status?.websocket.totalConnections ?? 0, sub: `Mode: ${status?.websocket.pubSubMode ?? 'memory'}` },
          { label: 'Blocked Chats', value: status?.totals.blockedMessages ?? 0, sub: `of ${status?.totals.chatMessages ?? 0} total` },
          {
            label: 'AI Commentary',
            value: `${status?.aiStats.commentaryAi ?? 0} AI / ${status?.aiStats.commentaryFallback ?? 0} Fb`,
            sub: status?.geminiConfigured ? 'Gemini enabled' : 'Deterministic fallback',
          },
        ].map((kpi) => (
          <div key={kpi.label} className="glass-card rounded-2xl p-5">
            <div className="text-xs text-slate-400">{kpi.label}</div>
            <div className="font-mono font-black text-2xl text-white mt-1 tabular-nums">{kpi.value}</div>
            <div className="text-[11px] text-slate-500 mt-1">{kpi.sub}</div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Recent Moderation Decisions */}
        <div className="glass-card rounded-2xl p-5">
          <h3 className="font-display font-bold text-sm text-white mb-3 flex items-center gap-2">
            <Activity className="h-4 w-4 text-accent" /> Recent Moderation Decisions
          </h3>
          {!status || status.recentModerations.length === 0 ? (
            <p className="text-sm text-slate-400">No moderation events recorded since server start.</p>
          ) : (
            <div className="space-y-2 max-h-64 overflow-y-auto">
              {status.recentModerations.map((m) => (
                <div key={m.id} className="p-3 rounded-xl bg-surface/80 border border-slate-800 text-xs space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-white">{m.userName}</span>
                    <span
                      className={`px-2 py-0.5 rounded-full font-bold uppercase text-[10px] ${
                        m.status === 'approved' ? 'bg-accent/15 text-accent' : 'bg-danger/15 text-danger'
                      }`}
                    >
                      {m.status} · {m.source}
                    </span>
                  </div>
                  <p className="text-slate-300 truncate">{m.textPreview}</p>
                  {m.reason && <p className="text-danger">{m.reason}</p>}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Recent API Errors */}
        <div className="glass-card rounded-2xl p-5">
          <h3 className="font-display font-bold text-sm text-white mb-3 flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-danger" /> Recent API Errors
          </h3>
          {!status || status.recentErrors.length === 0 ? (
            <p className="text-sm text-slate-400">No API errors recorded.</p>
          ) : (
            <div className="space-y-2 max-h-64 overflow-y-auto">
              {status.recentErrors.map((e) => (
                <div key={e.id} className="p-3 rounded-xl bg-surface/80 border border-slate-800 text-xs space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-danger font-bold">
                      {e.statusCode} {e.method} {e.path}
                    </span>
                    <span className="text-slate-500">
                      {new Date(e.timestamp).toLocaleTimeString()}
                    </span>
                  </div>
                  <p className="text-slate-300">{e.message}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="glass-card rounded-2xl p-5 flex items-center justify-between flex-wrap gap-3 text-xs text-slate-400">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-violet-300" />
          <span>
            Ask the Match calls: <strong className="text-white">{status?.aiStats.askAiCount ?? 0}</strong> AI /{' '}
            <strong className="text-white">{status?.aiStats.askFallbackCount ?? 0}</strong> Fallback
          </span>
        </div>
        <span>Users: {status?.totals.users ?? 0} · Balls: {status?.totals.balls ?? 0} · Predictions: {status?.totals.predictions ?? 0}</span>
      </div>
    </div>
  );
}
