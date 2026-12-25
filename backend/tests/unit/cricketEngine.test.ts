import { describe, it, expect } from 'vitest';
import {
  calculateRunRate,
  deriveInningsState,
  formatBallLabel,
  formatOvers,
  getOverAndBall,
  simulateNextDelivery,
  BallRecord,
} from '../../src/services/cricketEngine';

describe('cricketEngine unit tests', () => {
  it('formats overs in cricket notation accurately', () => {
    expect(formatOvers(0)).toBe('0.0');
    expect(formatOvers(1)).toBe('0.1');
    expect(formatOvers(5)).toBe('0.5');
    expect(formatOvers(6)).toBe('1.0');
    expect(formatOvers(13)).toBe('2.1');
    expect(formatOvers(120)).toBe('20.0');
  });

  it('calculates run rate using legal balls faced', () => {
    expect(calculateRunRate(10, 0)).toBe(0);
    expect(calculateRunRate(12, 6)).toBe(12);
    expect(calculateRunRate(20, 12)).toBe(10);
    expect(calculateRunRate(15, 9)).toBe(10);
  });

  it('maps legal and illegal deliveries to the correct over/ball', () => {
    expect(getOverAndBall(0, true)).toEqual({ over: 1, ball: 1 });
    expect(getOverAndBall(5, true)).toEqual({ over: 1, ball: 6 });
    expect(getOverAndBall(6, true)).toEqual({ over: 2, ball: 1 });
    // Illegal delivery does not advance legal count
    expect(getOverAndBall(3, false)).toEqual({ over: 1, ball: 4 });
  });

  it('derives scorecard correctly with wides, no-balls, boundaries, and wickets', () => {
    const base = new Date();
    const balls: BallRecord[] = [
      { matchId: 'demo', inningsNumber: 1, seq: 1, over: 1, ball: 1, batter: 'R. Sharma', bowler: 'M. Starc', runs: 4, extras: 0, extraType: null, totalRuns: 4, wicket: false, wicketType: null, dismissedBatter: null, isLegal: true, commentary: '', timestamp: base },
      { matchId: 'demo', inningsNumber: 1, seq: 2, over: 1, ball: 2, batter: 'R. Sharma', bowler: 'M. Starc', runs: 0, extras: 1, extraType: 'wide', totalRuns: 1, wicket: false, wicketType: null, dismissedBatter: null, isLegal: false, commentary: '', timestamp: base },
      { matchId: 'demo', inningsNumber: 1, seq: 3, over: 1, ball: 2, batter: 'R. Sharma', bowler: 'M. Starc', runs: 6, extras: 1, extraType: 'noball', totalRuns: 7, wicket: false, wicketType: null, dismissedBatter: null, isLegal: false, commentary: '', timestamp: base },
      { matchId: 'demo', inningsNumber: 1, seq: 4, over: 1, ball: 2, batter: 'R. Sharma', bowler: 'M. Starc', runs: 0, extras: 0, extraType: null, totalRuns: 0, wicket: true, wicketType: 'caught', dismissedBatter: 'R. Sharma', isLegal: true, commentary: '', timestamp: base },
    ];

    const state = deriveInningsState(balls, 'India', 'Australia');

    expect(state.totalRuns).toBe(12);
    expect(state.wickets).toBe(1);
    expect(state.legalBalls).toBe(2); // wide + noball excluded
    expect(state.overs).toBe('0.2');
    expect(state.runRate).toBe(36);
    expect(state.extras.wides).toBe(1);
    expect(state.extras.noBalls).toBe(1);
    expect(state.extras.total).toBe(2);

    const rohit = state.batters.find((b) => b.name === 'R. Sharma');
    expect(rohit).toBeDefined();
    expect(rohit?.runs).toBe(10);
    expect(rohit?.fours).toBe(1);
    expect(rohit?.sixes).toBe(1);
    expect(rohit?.isOut).toBe(true);

    const starc = state.bowlers.find((b) => b.name === 'M. Starc');
    expect(starc?.wickets).toBe(1);
    expect(starc?.wides).toBe(1);
    expect(starc?.noBalls).toBe(1);
    expect(starc?.runsConceded).toBe(12);
  });

  it('formats ball labels properly', () => {
    expect(formatBallLabel({ runs: 0, extras: 0, extraType: null, wicket: true })).toBe('W');
    expect(formatBallLabel({ runs: 0, extras: 1, extraType: 'wide', wicket: false })).toBe('Wd');
    expect(formatBallLabel({ runs: 4, extras: 1, extraType: 'noball', wicket: false })).toBe('Nb+4');
    expect(formatBallLabel({ runs: 6, extras: 0, extraType: null, wicket: false })).toBe('6');
  });

  it('simulates valid next deliveries deterministically', () => {
    const empty = deriveInningsState([], 'India', 'Australia');
    const wideBall = simulateNextDelivery(empty, () => 0.01);
    expect(wideBall.extraType).toBe('wide');
    expect(wideBall.isLegal).toBe(false);

    const sixBall = simulateNextDelivery(empty, () => 0.96);
    expect(sixBall.runs).toBe(6);
    expect(sixBall.isLegal).toBe(true);
  });
});
