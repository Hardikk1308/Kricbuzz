export type UserRole = 'fan' | 'admin';

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  role: UserRole;
}

export interface BallEvent {
  id?: string;
  matchId: string;
  innings: number;
  seq: number;
  over: number;
  ball: number;
  batter: string;
  bowler: string;
  runs: number;
  extras: number;
  extraType: string | null;
  totalRuns: number;
  wicket: boolean;
  wicketType: string | null;
  dismissedBatter: string | null;
  isLegal: boolean;
  commentary: string;
  commentarySource?: string;
  timestamp: string;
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

export interface LastSixBall {
  seq: number;
  over: number;
  ball: number;
  label: string;
  totalRuns: number;
  wicket: boolean;
  extraType: string | null;
}

export interface InningsDetail {
  number: number;
  battingTeam: string;
  bowlingTeam: string;
  target: number | null;
  status: string;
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
  lastSixBalls: LastSixBall[];
}

export interface MatchSummary {
  id: string;
  title: string;
  shortTitle: string;
  venue: string;
  format: string;
  status: 'LIVE' | 'UPCOMING' | 'COMPLETED';
  teamA: string;
  teamACode: string;
  teamAColor: string;
  teamB: string;
  teamBCode: string;
  teamBColor: string;
  totalOvers: number;
  currentInnings: number;
  lastSeq: number;
  isDemo: boolean;
  tossInfo: string | null;
  statusText: string;
  startTime: string;
  score: {
    battingTeam: string;
    runs: number;
    wickets: number;
    legalBalls: number;
    overs: string;
    runRate: number;
    target: number | null;
  } | null;
}

export interface MatchDetail extends Omit<MatchSummary, 'score'> {
  currentOverNumber: number;
  nextPredictableOver: number;
  innings: InningsDetail[];
  activeInnings: InningsDetail | null;
  recentBalls: BallEvent[];
}

export type PredictionBucket = '0-5' | '6-10' | '11+';

export interface PredictionItem {
  id: string;
  innings: number;
  over: number;
  bucket: PredictionBucket;
  createdAt: string;
  result: {
    actualBucket: PredictionBucket;
    actualRuns: number;
    points: number;
    outcome: 'exact' | 'adjacent' | 'miss';
  } | null;
}

export interface LeaderboardEntry {
  rank: number;
  userId: string;
  username: string;
  totalPoints: number;
  correctPredictions: number;
  totalPredictions: number;
  accuracy: number;
}

export interface ChatMessageItem {
  id: string;
  matchId: string;
  userId: string;
  userName: string;
  text: string;
  moderationSource?: string;
  createdAt: string;
}

export interface AdminStatus {
  match: {
    id: string;
    lastSeq: number;
    status: string;
    currentInnings: number;
    updatedAt: string;
  } | null;
  simulator: {
    running: Array<{ matchId: string; startedAt: string | null; deliveredCount: number }>;
    totalRunning: number;
  };
  websocket: {
    totalConnections: number;
    byMatch: Record<string, number>;
    pubSubMode: string;
  };
  geminiConfigured: boolean;
  totals: {
    users: number;
    balls: number;
    predictions: number;
    chatMessages: number;
    blockedMessages: number;
  };
  recentErrors: Array<{
    id: string;
    timestamp: string;
    method: string;
    path: string;
    statusCode: number;
    message: string;
  }>;
  recentModerations: Array<{
    id: string;
    timestamp: string;
    userName: string;
    textPreview: string;
    status: 'approved' | 'blocked';
    source: string;
    reason?: string;
  }>;
  aiStats: {
    commentaryPending: number;
    commentaryAi: number;
    commentaryFallback: number;
    askAiCount: number;
    askFallbackCount: number;
    lastCommentaryAt: string | null;
    lastError: string | null;
  };
}
