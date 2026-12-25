'use client';

import { InningsDetail } from '@/lib/types';

export function ScorecardView({ innings }: { innings: InningsDetail[] }) {
  if (!innings || innings.length === 0) {
    return (
      <div className="glass-card rounded-2xl p-8 text-center text-sm text-slate-400">
        Scorecard is not available yet.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {innings.map((inn) => (
        <div key={inn.number} className="glass-card rounded-2xl overflow-hidden">
          <div className="px-5 py-4 bg-surface/90 border-b border-slate-800 flex items-center justify-between flex-wrap gap-2">
            <div>
              <h3 className="font-display font-bold text-base text-white">
                {inn.battingTeam} — Innings {inn.number}
              </h3>
              <p className="text-xs text-slate-400">vs {inn.bowlingTeam}</p>
            </div>
            <div className="font-mono text-lg font-bold text-accent tabular-nums">
              {inn.totalRuns}/{inn.wickets}{' '}
              <span className="text-slate-400 text-sm font-normal">({inn.overs} ov · RR {inn.runRate.toFixed(2)})</span>
            </div>
          </div>

          {/* Batting Table */}
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="text-[11px] uppercase tracking-wider text-slate-400 bg-slate-900/50 border-b border-slate-800/80">
                <tr>
                  <th className="py-3 px-4">Batter</th>
                  <th className="py-3 px-3 text-right">R</th>
                  <th className="py-3 px-3 text-right">B</th>
                  <th className="py-3 px-3 text-right">4s</th>
                  <th className="py-3 px-3 text-right">6s</th>
                  <th className="py-3 px-4 text-right">SR</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {inn.batters.map((bat) => {
                  const active = bat.name === inn.currentStriker || bat.name === inn.currentNonStriker;
                  return (
                    <tr key={bat.name} className="hover:bg-slate-800/30 transition">
                      <td className="py-3 px-4">
                        <div className="font-medium text-white flex items-center gap-1.5">
                          {bat.name}
                          {active && !bat.isOut && (
                            <span className="text-accent text-xs font-bold">*</span>
                          )}
                        </div>
                        <div className="text-xs text-slate-400">
                          {bat.isOut ? bat.dismissal : active ? 'not out' : 'batting'}
                        </div>
                      </td>
                      <td className="py-3 px-3 text-right font-mono font-bold text-white tabular-nums">{bat.runs}</td>
                      <td className="py-3 px-3 text-right font-mono text-slate-300 tabular-nums">{bat.balls}</td>
                      <td className="py-3 px-3 text-right font-mono text-sky-300 tabular-nums">{bat.fours}</td>
                      <td className="py-3 px-3 text-right font-mono text-accent tabular-nums">{bat.sixes}</td>
                      <td className="py-3 px-4 text-right font-mono text-slate-300 tabular-nums">{bat.strikeRate.toFixed(1)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="px-4 py-2.5 bg-slate-900/40 border-t border-slate-800/70 flex items-center justify-between text-xs text-slate-400">
            <span>Extras</span>
            <span className="font-mono tabular-nums text-slate-200">
              {inn.extras.total} (wd {inn.extras.wides}, nb {inn.extras.noBalls}, b {inn.extras.byes}, lb {inn.extras.legByes})
            </span>
          </div>

          {/* Bowling Table */}
          <div className="border-t border-slate-800 overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="text-[11px] uppercase tracking-wider text-slate-400 bg-slate-900/50 border-b border-slate-800/80">
                <tr>
                  <th className="py-3 px-4">Bowler</th>
                  <th className="py-3 px-3 text-right">O</th>
                  <th className="py-3 px-3 text-right">R</th>
                  <th className="py-3 px-3 text-right">W</th>
                  <th className="py-3 px-3 text-right">WD</th>
                  <th className="py-3 px-4 text-right">ECON</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {inn.bowlers.map((bowl) => (
                  <tr key={bowl.name} className="hover:bg-slate-800/30 transition">
                    <td className="py-3 px-4 font-medium text-white">
                      {bowl.name}
                      {bowl.name === inn.currentBowler && (
                        <span className="ml-2 text-[10px] px-1.5 py-0.5 rounded bg-accent/15 text-accent">
                          Bowling
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-3 text-right font-mono text-slate-300 tabular-nums">{bowl.overs}</td>
                    <td className="py-3 px-3 text-right font-mono text-slate-200 tabular-nums">{bowl.runsConceded}</td>
                    <td className="py-3 px-3 text-right font-mono font-bold text-danger tabular-nums">{bowl.wickets}</td>
                    <td className="py-3 px-3 text-right font-mono text-slate-400 tabular-nums">{bowl.wides}</td>
                    <td className="py-3 px-4 text-right font-mono text-slate-300 tabular-nums">{bowl.economy.toFixed(2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ))}
    </div>
  );
}
