import { describe, it, expect } from 'vitest';
import { buildGroundedAnswerFromFacts } from '../../src/services/aiService';

const sampleFacts = {
  matchTitle: 'India vs Australia',
  teamA: 'India',
  teamB: 'Australia',
  battingTeam: 'India',
  bowlingTeam: 'Australia',
  inningsNumber: 1,
  totalRuns: 45,
  wickets: 2,
  overs: '5.0',
  legalBalls: 30,
  runRate: 9.0,
  extrasTotal: 3,
  currentBowler: 'P. Cummins',
  currentStriker: 'V. Kohli',
  currentNonStriker: 'S. Yadav',
  topScorer: { name: 'V. Kohli', runs: 24, balls: 15, fours: 3, sixes: 1 },
  topBowler: { name: 'J. Hazlewood', wickets: 2, runsConceded: 14, overs: '2.0' },
  lastCompletedOver: { over: 5, runs: 11, wickets: 0 },
  lastBall: { over: 5, ball: 6, commentary: 'Single taken.' },
};

describe('AI grounding unit tests', () => {
  it('answers top scorer accurately from verified facts', () => {
    const res = buildGroundedAnswerFromFacts('Who is the top scorer?', sampleFacts);
    expect(res.grounded).toBe(true);
    expect(res.answer).toContain('V. Kohli');
    expect(res.answer).toContain('24');
  });

  it('answers wickets count accurately', () => {
    const res = buildGroundedAnswerFromFacts('How many wickets have fallen?', sampleFacts);
    expect(res.grounded).toBe(true);
    expect(res.answer).toContain('2 wickets');
  });

  it('answers current run rate accurately', () => {
    const res = buildGroundedAnswerFromFacts('What is the current run rate?', sampleFacts);
    expect(res.grounded).toBe(true);
    expect(res.answer).toContain('9.00');
  });

  it('answers last over score accurately', () => {
    const res = buildGroundedAnswerFromFacts('How many runs did the last over produce?', sampleFacts);
    expect(res.grounded).toBe(true);
    expect(res.answer).toContain('Over 5');
    expect(res.answer).toContain('11 runs');
  });

  it('refuses to hallucinate when question cannot be answered from stored data', () => {
    const res = buildGroundedAnswerFromFacts('What is the weather forecast tomorrow in London?', sampleFacts);
    expect(res.grounded).toBe(false);
    expect(res.answer).toBe("I don't have enough match data to answer that accurately.");
  });

  it('refuses to hallucinate when match has no deliveries yet', () => {
    const res = buildGroundedAnswerFromFacts('Who is the top scorer?', {
      ...sampleFacts,
      legalBalls: 0,
      lastBall: null,
      topScorer: null,
      lastCompletedOver: null,
    });
    expect(res.grounded).toBe(false);
    expect(res.answer).toBe("I don't have enough match data to answer that accurately.");
  });
});
