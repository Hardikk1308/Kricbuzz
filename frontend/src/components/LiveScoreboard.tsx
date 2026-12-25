'use client';

import { motion } from 'framer-motion';
import { Wifi, WifiOff, RefreshCw, MapPin, TrendingUp } from 'lucide-react';
import { MatchDetail } from '@/lib/types';
import { SocketStatus } from '@/lib/useMatchSocket';
import { LastSixBalls } from './LastSixBalls';

interface Props {
  match: MatchDetail;
  socketStatus: SocketStatus;
}

export function LiveScoreboard({ match, socketStatus }: Props) {
  const inn = match.activeInnings;
  const striker = inn?.batters.find((b) => b.name === inn.currentStriker);
  const nonStriker = inn?.batters.find((b) => b.name === inn.currentNonStriker);
  const bowler = inn?.bowlers.find((b) => b.name === inn.currentBowler);

  const battingCode = inn?.battingTeam === match.teamA ? match.teamACode : match.teamBCode;
  const bowlingCode = inn?.bowlingTeam === match.teamA ? match.teamACode : match.teamBCode;
  const battingColor = inn?.battingTeam === match.teamA ? match.teamAColor : match.teamBColor;
  const bowlingColor = inn?.bowlingTeam === match.teamA ? match.teamAColor : match.teamBColor;

  const statusBadge = {
    live: { label: 'LIVE SYNC', color: 'text-accent bg-accent/15 border-accent/30', Icon: Wifi },
    connecting: { label: 'CONNECTING', color: 'text-sky-300 bg-sky-500/15 border-sky-400/30', Icon: RefreshCw },
    reconnecting: { label: 'RECONNECTING', color: 'text-amber-300 bg-amber-500/15 border-amber-400/30', Icon: RefreshCw },
    offline: { label: 'OFFLINE', color: 'text-danger bg-danger/15 border-danger/30', Icon: WifiOff },
  }[socketStatus];

  const StatusIcon = statusBadge.Icon;

  return (
    <motion.section
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      className="rounded-3xl bg-gradient-to-br from-[#131d31] via-[#0f1729] to-[#0b1322] scoreboard-glow p-5 sm:p-7 relative overflow-hidden"
    >
      {/* Subtle ambient glow */}
      <div className="pointer-events-none absolute -top-24 -right-24 h-64 w-64 rounded-full bg-accent/10 blur-3xl" />

      {/* Top row: status + venue + ws badge */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-5 relative">
        <div className="flex items-center gap-3 flex-wrap">
          <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-accent/15 border border-accent/40 text-accent text-xs font-bold tracking-wider uppercase">
            <span className="h-2 w-2 rounded-full bg-accent live-dot" />
            {match.status} · {match.format}
          </span>
          <span className="text-xs text-slate-400 inline-flex items-center gap-1.5">
            <MapPin className="h-3.5 w-3.5" />
            {match.venue}
          </span>
        </div>

        <span
          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[11px] font-semibold tracking-wide ${statusBadge.color}`}
          aria-live="polite"
        >
          <StatusIcon className={`h-3 w-3 ${socketStatus === 'connecting' || socketStatus === 'reconnecting' ? 'animate-spin' : ''}`} />
          {statusBadge.label}
        </span>
      </div>

      {/* Main score display */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center relative">
        <div className="lg:col-span-7 space-y-3">
          <div className="flex items-center gap-3">
            <div
              className="h-12 w-12 rounded-2xl flex items-center justify-center font-display font-black text-base text-slate-950 shadow-lg shrink-0"
              style={{ backgroundColor: battingColor }}
            >
              {battingCode}
            </div>
            <div>
              <div className="flex items-center gap-2 text-slate-300 text-sm font-medium">
                <span>{inn?.battingTeam || match.teamA}</span>
                <span className="text-slate-600">vs</span>
                <span className="text-slate-400">{inn?.bowlingTeam || match.teamB}</span>
                <span
                  className="h-2.5 w-2.5 rounded-full inline-block"
                  style={{ backgroundColor: bowlingColor }}
                />
                <span className="text-xs text-slate-500">({bowlingCode})</span>
              </div>
              <div className="text-xs text-slate-400">
                Innings {match.currentInnings} · Seq #{match.lastSeq}
                {inn?.target ? ` · Target ${inn.target}` : ''}
              </div>
            </div>
          </div>

          <div className="flex items-baseline gap-4 flex-wrap">
            <motion.div
              key={`${inn?.totalRuns}-${inn?.wickets}`}
              initial={{ scale: 1.03 }}
              animate={{ scale: 1 }}
              className="font-display font-black text-5xl sm:text-6xl tracking-tight text-white tabular-nums"
            >
              {inn?.totalRuns ?? 0}
              <span className="text-slate-500">/</span>
              {inn?.wickets ?? 0}
            </motion.div>
            <div className="flex items-center gap-3 text-slate-300 font-mono text-lg sm:text-xl tabular-nums">
              <span>({inn?.overs ?? '0.0'} ov)</span>
              <span className="inline-flex items-center gap-1 text-accent text-sm font-semibold px-2.5 py-1 rounded-lg bg-accent/10 border border-accent/25">
                <TrendingUp className="h-3.5 w-3.5" />
                CRR {(inn?.runRate ?? 0).toFixed(2)}
              </span>
            </div>
          </div>

          <p className="text-sm text-slate-300">{match.statusText}</p>
        </div>

        {/* Crease & Bowling panel */}
        <div className="lg:col-span-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-3">
          <div className="rounded-2xl bg-surface/80 border border-slate-800 p-3.5">
            <div className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold mb-2">
              At the Crease
            </div>
            <div className="space-y-2 text-sm">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-white flex items-center gap-1.5">
                  <span className="h-1.5 w-1.5 rounded-full bg-accent" />
                  {inn?.currentStriker || '-'}*
                </span>
                <span className="font-mono tabular-nums text-slate-200">
                  {striker ? `${striker.runs} (${striker.balls})` : '0 (0)'}
                </span>
              </div>
              <div className="flex items-center justify-between text-slate-400">
                <span>{inn?.currentNonStriker || '-'}</span>
                <span className="font-mono tabular-nums">
                  {nonStriker ? `${nonStriker.runs} (${nonStriker.balls})` : '0 (0)'}
                </span>
              </div>
            </div>
          </div>

          <div className="rounded-2xl bg-surface/80 border border-slate-800 p-3.5">
            <div className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold mb-1.5">
              Current Bowler
            </div>
            <div className="flex items-center justify-between text-sm">
              <span className="font-semibold text-white">{inn?.currentBowler || '-'}</span>
              <span className="font-mono tabular-nums text-slate-200">
                {bowler ? `${bowler.wickets}-${bowler.runsConceded} (${bowler.overs})` : '0-0 (0.0)'}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom strip: Last 6 deliveries */}
      <div className="mt-6 pt-5 border-t border-slate-800/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3 relative">
        <div className="flex items-center gap-3 flex-wrap">
          <span className="text-xs uppercase tracking-wider font-semibold text-slate-400">
            Last 6 balls
          </span>
          <LastSixBalls balls={inn?.lastSixBalls ?? []} />
        </div>
        {inn && inn.extras.total > 0 && (
          <div className="text-xs text-slate-400 font-mono tabular-nums">
            Extras: {inn.extras.total} (Wd {inn.extras.wides}, Nb {inn.extras.noBalls}, Lb {inn.extras.legByes})
          </div>
        )}
      </div>
    </motion.section>
  );
}
