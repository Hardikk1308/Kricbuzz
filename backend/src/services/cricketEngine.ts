export type ExtraType = 'wide' | 'noball' | 'bye' | 'legbye' | null;
export type PredictionBucket = '0-5' | '6-10' | '11+';

export interface BallRecord {
  matchId: string;
  inningsNumber: number;
  seq: number;
  over: number;
  ball: number;
  batter: string;
  bowler: string;
  runs: number;
  extras: number;
  extraType: ExtraType;
  totalRuns: number;
  wicket: boolean;
  wicketType: string | null;
  dismissedBatter: string | null;
  isLegal: boolean;
  commentary: string;
  commentarySource?: string;
  timestamp: Date;
}

export interface BatterStats {
  name: string;
  runs: number;
  balls: number;
  fours: number;
  sixes: number;
  strikeRate: number;
  dismissal: string | null;
  isOut: boolean;
}

export interface BowlerStats {
  name: string;
  legalBalls: number;
  overs: string;
  runsConceded: number;
  wickets: number;
  wides: number;
  noBalls: number;
  economy: number;
}

export interface OverSummary {
  innings: number;
  over: number;
  runs: number;
  wickets: number;
  legalBalls: number;
  isComplete: boolean;
  events: string[];
}

export const TEAM_ROSTERS: Record<string, { batters: string[]; bowlers: string[] }> = {
  India: {
    batters: [
      'R. Sharma',
      'Y. Jaiswal',
      'V. Kohli',
      'S. Yadav',
      'R. Pant',
      'H. Pandya',
      'R. Jadeja',
      'A. Patel',
      'J. Bumrah',
      'A. Singh',
      'M. Siraj',
    ],
    bowlers: ['J. Bumrah', 'A. Singh', 'M. Siraj', 'H. Pandya', 'A. Patel', 'R. Jadeja'],
  },
  Australia: {
    batters: [
      'T. Head',
      'M. Marsh',
      'S. Smith',
      'G. Maxwell',
      'M. Stoinis',
      'T. David',
      'M. Wade',
      'P. Cummins',
      'M. Starc',
      'J. Hazlewood',
      'A. Zampa',
    ],
    bowlers: ['M. Starc', 'J. Hazlewood', 'P. Cummins', 'A. Zampa', 'G. Maxwell', 'M. Stoinis'],
  },
};

export function formatOvers(legalBalls: number): string {
  const safeBalls = Math.max(0, Math.floor(legalBalls));
  const completedOvers = Math.floor(safeBalls / 6);
  const ballsInOver = safeBalls % 6;
  return `${completedOvers}.${ballsInOver}`;
}

export function calculateRunRate(runs: number, legalBalls: number): number {
  if (legalBalls <= 0) return 0;
  return Number(((runs * 6) / legalBalls).toFixed(2));
}

export function getOverAndBall(legalBallsBefore: number, isLegal: boolean): { over: number; ball: number } {
  const completedOvers = Math.floor(legalBallsBefore / 6);
  const ballsInCurrentOver = legalBallsBefore % 6;
  if (isLegal) {
    return { over: completedOvers + 1, ball: ballsInCurrentOver + 1 };
  }
  // Illegal deliveries belong to the current in-progress over
  return { over: completedOvers + 1, ball: Math.min(6, ballsInCurrentOver + 1) };
}

export function formatBallLabel(ball: Pick<BallRecord, 'runs' | 'extras' | 'extraType' | 'wicket'>): string {
  if (ball.wicket) return 'W';
  if (ball.extraType === 'wide') return ball.extras > 1 ? `Wd+${ball.extras}` : 'Wd';
  if (ball.extraType === 'noball') return ball.runs > 0 ? `Nb+${ball.runs}` : 'Nb';
  if (ball.extraType === 'bye') return `B${ball.extras}`;
  if (ball.extraType === 'legbye') return `LB${ball.extras}`;
  return String(ball.runs);
}

export function getBucketForRuns(runs: number): PredictionBucket {
  if (runs <= 5) return '0-5';
  if (runs <= 10) return '6-10';
  return '11+';
}

export function scorePrediction(
  predictedBucket: PredictionBucket,
  actualRuns: number
): { actualBucket: PredictionBucket; points: number; outcome: 'exact' | 'adjacent' | 'miss' } {
  const actualBucket = getBucketForRuns(actualRuns);
  if (predictedBucket === actualBucket) {
    return { actualBucket, points: 10, outcome: 'exact' };
  }
  const order: PredictionBucket[] = ['0-5', '6-10', '11+'];
  const distance = Math.abs(order.indexOf(predictedBucket) - order.indexOf(actualBucket));
  if (distance === 1) {
    return { actualBucket, points: 3, outcome: 'adjacent' };
  }
  return { actualBucket, points: 0, outcome: 'miss' };
}

export function buildDeterministicCommentary(ball: {
  runs: number;
  extras: number;
  extraType: ExtraType;
  wicket: boolean;
  wicketType: string | null;
  batter: string;
  bowler: string;
  over: number;
  ball: number;
}): string {
  if (ball.wicket) {
    const how = ball.wicketType || 'out';
    return `Wicket! ${ball.batter} is dismissed (${how}) off ${ball.bowler}.`;
  }
  if (ball.extraType === 'wide') {
    return `Wide ball from ${ball.bowler}. ${ball.extras} extra run${ball.extras === 1 ? '' : 's'} added.`;
  }
  if (ball.extraType === 'noball') {
    return ball.runs > 0
      ? `No-ball! ${ball.batter} scores ${ball.runs} plus ${ball.extras} extra run.`
      : `No-ball called against ${ball.bowler}. ${ball.extras} extra run added.`;
  }
  if (ball.extraType === 'bye' || ball.extraType === 'legbye') {
    const label = ball.extraType === 'bye' ? 'Bye' : 'Leg bye';
    return `${label}: ${ball.extras} run${ball.extras === 1 ? '' : 's'} added to the total.`;
  }
  if (ball.runs === 6) {
    return `Six runs! ${ball.batter} clears the boundary off ${ball.bowler}.`;
  }
  if (ball.runs === 4) {
    return `That is a boundary! Four runs added to the total by ${ball.batter}.`;
  }
  if (ball.runs === 0) {
    return `Dot ball. No run scored off ${ball.bowler}.`;
  }
  return `${ball.runs} run${ball.runs === 1 ? '' : 's'} taken by ${ball.batter} off ${ball.bowler}.`;
}

export interface DerivedInningsState {
  totalRuns: number;
  wickets: number;
  legalBalls: number;
  overs: string;
  runRate: number;
  extras: {
    wides: number;
    noBalls: number;
    byes: number;
    legByes: number;
    total: number;
  };
  batters: BatterStats[];
  bowlers: BowlerStats[];
  overSummaries: OverSummary[];
  currentStriker: string;
  currentNonStriker: string;
  currentBowler: string;
  lastSixBalls: Array<{
    seq: number;
    over: number;
    ball: number;
    label: string;
    totalRuns: number;
    wicket: boolean;
    extraType: ExtraType;
  }>;
}

export function deriveInningsState(
  balls: BallRecord[],
  battingTeam: string,
  bowlingTeam: string
): DerivedInningsState {
  const battingRoster = TEAM_ROSTERS[battingTeam]?.batters ?? TEAM_ROSTERS.India.batters;
  const bowlingRoster = TEAM_ROSTERS[bowlingTeam]?.bowlers ?? TEAM_ROSTERS.Australia.bowlers;

  const batterMap = new Map<string, BatterStats>();
  const bowlerMap = new Map<string, BowlerStats>();
  const overMap = new Map<number, OverSummary>();

  const ensureBatter = (name: string): BatterStats => {
    let entry = batterMap.get(name);
    if (!entry) {
      entry = { name, runs: 0, balls: 0, fours: 0, sixes: 0, strikeRate: 0, dismissal: null, isOut: false };
      batterMap.set(name, entry);
    }
    return entry;
  };

  const ensureBowler = (name: string): BowlerStats => {
    let entry = bowlerMap.get(name);
    if (!entry) {
      entry = { name, legalBalls: 0, overs: '0.0', runsConceded: 0, wickets: 0, wides: 0, noBalls: 0, economy: 0 };
      bowlerMap.set(name, entry);
    }
    return entry;
  };

  let totalRuns = 0;
  let wickets = 0;
  let legalBalls = 0;
  let wides = 0;
  let noBalls = 0;
  let byes = 0;
  let legByes = 0;

  let striker = battingRoster[0];
  let nonStriker = battingRoster[1];
  let nextBatterIdx = 2;

  const sorted = [...balls].sort((a, b) => a.seq - b.seq);

  for (const b of sorted) {
    const bat = ensureBatter(b.batter);
    const bowl = ensureBowler(b.bowler);

    totalRuns += b.totalRuns;

    if (b.extraType === 'wide') {
      wides += b.extras;
      bowl.wides += b.extras;
      bowl.runsConceded += b.totalRuns;
    } else if (b.extraType === 'noball') {
      noBalls += b.extras;
      bowl.noBalls += b.extras;
      bat.runs += b.runs;
      bat.balls += 1;
      if (b.runs === 4) bat.fours += 1;
      if (b.runs === 6) bat.sixes += 1;
      bowl.runsConceded += b.totalRuns;
    } else if (b.extraType === 'bye') {
      byes += b.extras;
      bat.balls += 1;
    } else if (b.extraType === 'legbye') {
      legByes += b.extras;
      bat.balls += 1;
    } else {
      bat.runs += b.runs;
      bat.balls += 1;
      if (b.runs === 4) bat.fours += 1;
      if (b.runs === 6) bat.sixes += 1;
      bowl.runsConceded += b.runs;
    }

    if (b.isLegal) {
      legalBalls += 1;
      bowl.legalBalls += 1;
    }

    // Track over summary
    let os = overMap.get(b.over);
    if (!os) {
      os = {
        innings: b.inningsNumber,
        over: b.over,
        runs: 0,
        wickets: 0,
        legalBalls: 0,
        isComplete: false,
        events: [],
      };
      overMap.set(b.over, os);
    }
    os.runs += b.totalRuns;
    if (b.wicket) os.wickets += 1;
    if (b.isLegal) os.legalBalls += 1;
    os.isComplete = os.legalBalls >= 6;
    os.events.push(formatBallLabel(b));

    // Handle strike rotation for odd runs
    if (b.batter === nonStriker) {
      const tmp = striker;
      striker = nonStriker;
      nonStriker = tmp;
    }

    if (b.wicket) {
      wickets += 1;
      bowl.wickets += 1;
      bat.isOut = true;
      bat.dismissal = `${b.wicketType || 'caught'} b ${b.bowler}`;
      const nextBatter = battingRoster[nextBatterIdx] ?? `Batter ${nextBatterIdx + 1}`;
      nextBatterIdx += 1;
      striker = nextBatter;
    } else if (b.runs % 2 === 1) {
      const tmp = striker;
      striker = nonStriker;
      nonStriker = tmp;
    }

    if (b.isLegal && legalBalls % 6 === 0) {
      const tmp = striker;
      striker = nonStriker;
      nonStriker = tmp;
    }
  }

  // Finalize rates
  const batters = Array.from(batterMap.values()).map((bat) => ({
    ...bat,
    strikeRate: bat.balls > 0 ? Number(((bat.runs * 100) / bat.balls).toFixed(1)) : 0,
  }));

  const bowlers = Array.from(bowlerMap.values()).map((bowl) => ({
    ...bowl,
    overs: formatOvers(bowl.legalBalls),
    economy: bowl.legalBalls > 0 ? Number(((bowl.runsConceded * 6) / bowl.legalBalls).toFixed(2)) : 0,
  }));

  const currentOverIdx = Math.floor(legalBalls / 6);
  const currentBowler = bowlingRoster[currentOverIdx % bowlingRoster.length];

  ensureBatter(striker);
  ensureBatter(nonStriker);

  const lastSixBalls = sorted.slice(-6).map((b) => ({
    seq: b.seq,
    over: b.over,
    ball: b.ball,
    label: formatBallLabel(b),
    totalRuns: b.totalRuns,
    wicket: b.wicket,
    extraType: b.extraType,
  }));

  return {
    totalRuns,
    wickets,
    legalBalls,
    overs: formatOvers(legalBalls),
    runRate: calculateRunRate(totalRuns, legalBalls),
    extras: {
      wides,
      noBalls,
      byes,
      legByes,
      total: wides + noBalls + byes + legByes,
    },
    batters,
    bowlers,
    overSummaries: Array.from(overMap.values()).sort((a, b) => a.over - b.over),
    currentStriker: striker,
    currentNonStriker: nonStriker,
    currentBowler,
    lastSixBalls,
  };
}

export interface GeneratedDelivery {
  over: number;
  ball: number;
  batter: string;
  bowler: string;
  runs: number;
  extras: number;
  extraType: ExtraType;
  totalRuns: number;
  wicket: boolean;
  wicketType: string | null;
  dismissedBatter: string | null;
  isLegal: boolean;
  commentary: string;
}

const WICKET_TYPES = ['caught', 'bowled', 'lbw', 'caught behind', 'run out'];

export function simulateNextDelivery(
  state: DerivedInningsState,
  randomFn: () => number = Math.random
): GeneratedDelivery {
  const r = randomFn();
  let runs = 0;
  let extras = 0;
  let extraType: ExtraType = null;
  let wicket = false;
  let wicketType: string | null = null;
  let isLegal = true;

  if (r < 0.04) {
    extraType = 'wide';
    extras = 1;
    isLegal = false;
  } else if (r < 0.065) {
    extraType = 'noball';
    extras = 1;
    runs = randomFn() < 0.35 ? 4 : randomFn() < 0.5 ? 1 : 0;
    isLegal = false;
  } else if (r < 0.085) {
    extraType = 'legbye';
    extras = 1;
    isLegal = true;
  } else if (r < 0.145) {
    wicket = true;
    wicketType = WICKET_TYPES[Math.floor(randomFn() * WICKET_TYPES.length)];
    isLegal = true;
  } else if (r < 0.42) {
    runs = 0;
  } else if (r < 0.68) {
    runs = 1;
  } else if (r < 0.78) {
    runs = 2;
  } else if (r < 0.81) {
    runs = 3;
  } else if (r < 0.93) {
    runs = 4;
  } else {
    runs = 6;
  }

  const { over, ball } = getOverAndBall(state.legalBalls, isLegal);
  const batter = state.currentStriker;
  const bowler = state.currentBowler;
  const totalRuns = runs + extras;

  const commentary = buildDeterministicCommentary({
    runs,
    extras,
    extraType,
    wicket,
    wicketType,
    batter,
    bowler,
    over,
    ball,
  });

  return {
    over,
    ball,
    batter,
    bowler,
    runs,
    extras,
    extraType,
    totalRuns,
    wicket,
    wicketType,
    dismissedBatter: wicket ? batter : null,
    isLegal,
    commentary,
  };
}
