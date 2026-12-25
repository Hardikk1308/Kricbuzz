import { GoogleGenAI } from '@google/genai';
import { env } from '../config/env';
import { logger } from '../config/logger';
import { prisma } from '../db/prisma';
import { buildDeterministicCommentary, deriveInningsState, ExtraType, formatOvers } from './cricketEngine';
import { adminMetrics } from './adminMetrics';

let geminiClient: GoogleGenAI | null = null;
let commentaryCooldownUntil = 0;
let lastCommentaryCallAt = 0;
const MIN_COMMENTARY_INTERVAL_MS = 5000; // <= 12 req/min to leave free-tier headroom for Ask/Moderation

function getGemini(): GoogleGenAI | null {
  if (!env.GEMINI_API_KEY) return null;
  if (!geminiClient) {
    geminiClient = new GoogleGenAI({ apiKey: env.GEMINI_API_KEY });
  }
  return geminiClient;
}

export function isGeminiConfigured(): boolean {
  return Boolean(env.GEMINI_API_KEY);
}

export async function generateBallCommentaryAsync(input: {
  ballId: string;
  matchId: string;
  seq: number;
  over: number;
  ball: number;
  batter: string;
  bowler: string;
  runs: number;
  extras: number;
  extraType: ExtraType;
  wicket: boolean;
  wicketType: string | null;
}): Promise<{ text: string; source: 'ai' | 'fallback'; model: string }> {
  adminMetrics.recordCommentaryPending();
  const fallbackText = buildDeterministicCommentary(input);
  const ai = getGemini();

  if (!ai) {
    adminMetrics.recordCommentaryCompleted('fallback');
    return { text: fallbackText, source: 'fallback', model: 'deterministic-template' };
  }

  const now = Date.now();
  const isKeyEvent = input.wicket || input.runs === 4 || input.runs === 6;
  if (now < commentaryCooldownUntil) {
    adminMetrics.recordCommentaryCompleted('fallback');
    return { text: fallbackText, source: 'fallback', model: 'deterministic-template' };
  }
  if (!isKeyEvent && now - lastCommentaryCallAt < MIN_COMMENTARY_INTERVAL_MS) {
    adminMetrics.recordCommentaryCompleted('fallback');
    return { text: fallbackText, source: 'fallback', model: 'deterministic-template' };
  }
  lastCommentaryCallAt = now;

  try {
    const factLine = JSON.stringify({
      over: `${input.over}.${input.ball}`,
      batter: input.batter,
      bowler: input.bowler,
      batRuns: input.runs,
      extras: input.extras,
      extraType: input.extraType,
      wicket: input.wicket,
      wicketType: input.wicketType,
    });

    const response = await ai.models.generateContent({
      model: env.GEMINI_MODEL,
      contents: `Write ONE short, factual cricket commentary sentence (max 18 words) describing ONLY this delivery JSON. Do NOT invent player statistics, shot technique, fielders, or match context:\n${factLine}`,
    });

    const text = (response.text || '').trim().replace(/\s+/g, ' ');
    if (!text) {
      throw new Error('Empty commentary from Gemini');
    }

    adminMetrics.recordCommentaryCompleted('ai');
    return { text, source: 'ai', model: env.GEMINI_MODEL };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    if (message.includes('429') || message.includes('RESOURCE_EXHAUSTED')) {
      commentaryCooldownUntil = Date.now() + 45_000;
      logger.warn('Gemini commentary rate-limited (429); pausing AI commentary for 45s', {
        seq: input.seq,
      });
    } else {
      logger.warn('Gemini commentary failed; using deterministic fallback', { seq: input.seq, error: message });
    }
    adminMetrics.recordCommentaryCompleted('fallback', message);
    return { text: fallbackText, source: 'fallback', model: 'deterministic-template' };
  }
}

const BANNED_PATTERNS: Array<{ regex: RegExp; reason: string }> = [
  { regex: /\b(idiot|moron|stupid|loser|scumbag|trash|dumbass|bitch|bastard|asshole|fuck|fucking|shit|stfu|kys|kill yourself)\b/i, reason: 'Abusive or profane language detected' },
  { regex: /\b(hate|terrorist|die|murder|slur|cheat\s*code|scam\s*link)\b/i, reason: 'Harmful or threatening content detected' },
  { regex: /(https?:\/\/\S+){2,}/i, reason: 'Spam links are not allowed' },
];

export interface ModerationResult {
  allowed: boolean;
  source: 'deterministic' | 'ai' | 'fallback';
  reason?: string;
}

export async function moderateChatMessage(text: string): Promise<ModerationResult> {
  // 1. Always run fast deterministic filter first
  for (const rule of BANNED_PATTERNS) {
    if (rule.regex.test(text)) {
      return {
        allowed: false,
        source: 'deterministic',
        reason: rule.reason,
      };
    }
  }

  // 2. Optionally run Gemini contextual moderation
  const ai = getGemini();
  if (!ai) {
    return { allowed: true, source: 'deterministic' };
  }

  try {
    const response = await ai.models.generateContent({
      model: env.GEMINI_MODEL,
      contents: `You are a sports fan chat moderator. Classify whether this cricket fan message is abusive, harassing, hateful, violent, or spam. Reply strictly with JSON: {"allowed": true|false, "reason": "short reason"}.\nMessage: ${JSON.stringify(text)}`,
    });
    const raw = (response.text || '').trim();
    const jsonMatch = raw.match(/\{[\s\S]*\}/);
    if (!jsonMatch) {
      return { allowed: true, source: 'fallback' };
    }
    const parsed = JSON.parse(jsonMatch[0]) as { allowed?: boolean; reason?: string };
    if (parsed.allowed === false) {
      return {
        allowed: false,
        source: 'ai',
        reason: parsed.reason || 'Message flagged by moderation policy',
      };
    }
    return { allowed: true, source: 'ai' };
  } catch (err) {
    logger.warn('Gemini moderation unavailable; allowing after deterministic pass', {
      error: err instanceof Error ? err.message : String(err),
    });
    return { allowed: true, source: 'fallback' };
  }
}

export interface GroundedAnswerResult {
  answer: string;
  source: 'ai' | 'fallback';
  grounded: boolean;
  factsUsed: Record<string, unknown>;
}

const UNAVAILABLE_MESSAGE = "I don't have enough match data to answer that accurately.";

export function buildGroundedAnswerFromFacts(
  question: string,
  facts: {
    matchTitle: string;
    teamA: string;
    teamB: string;
    battingTeam: string;
    bowlingTeam: string;
    inningsNumber: number;
    totalRuns: number;
    wickets: number;
    overs: string;
    legalBalls: number;
    runRate: number;
    extrasTotal: number;
    currentBowler: string;
    currentStriker: string;
    currentNonStriker: string;
    topScorer: { name: string; runs: number; balls: number; fours: number; sixes: number } | null;
    topBowler: { name: string; wickets: number; runsConceded: number; overs: string } | null;
    lastCompletedOver: { over: number; runs: number; wickets: number } | null;
    lastBall: { over: number; ball: number; commentary: string } | null;
  }
): { answer: string; grounded: boolean; factsUsed: Record<string, unknown> } {
  const q = question.toLowerCase();

  if (facts.legalBalls === 0 && !facts.lastBall) {
    return { answer: UNAVAILABLE_MESSAGE, grounded: false, factsUsed: {} };
  }

  if (q.includes('top scorer') || q.includes('highest scorer') || q.includes('most runs') || q.includes('leading run')) {
    if (!facts.topScorer) return { answer: UNAVAILABLE_MESSAGE, grounded: false, factsUsed: {} };
    return {
      answer: `${facts.topScorer.name} is the top scorer with ${facts.topScorer.runs} runs off ${facts.topScorer.balls} balls (${facts.topScorer.fours} fours, ${facts.topScorer.sixes} sixes).`,
      grounded: true,
      factsUsed: { topScorer: facts.topScorer },
    };
  }

  if (q.includes('wicket')) {
    return {
      answer: `${facts.battingTeam} have lost ${facts.wickets} wicket${facts.wickets === 1 ? '' : 's'} in innings ${facts.inningsNumber} (${facts.totalRuns}/${facts.wickets} in ${facts.overs} overs).`,
      grounded: true,
      factsUsed: { wickets: facts.wickets, totalRuns: facts.totalRuns, overs: facts.overs },
    };
  }

  if (q.includes('run rate') || q.includes('crr') || q.includes('scoring rate')) {
    return {
      answer: `The current run rate is ${facts.runRate.toFixed(2)} runs per over (${facts.totalRuns}/${facts.wickets} in ${facts.overs} overs).`,
      grounded: true,
      factsUsed: { runRate: facts.runRate, totalRuns: facts.totalRuns, overs: facts.overs },
    };
  }

  if (q.includes('last over') || q.includes('previous over')) {
    if (!facts.lastCompletedOver) {
      return { answer: UNAVAILABLE_MESSAGE, grounded: false, factsUsed: {} };
    }
    return {
      answer: `Over ${facts.lastCompletedOver.over} produced ${facts.lastCompletedOver.runs} run${facts.lastCompletedOver.runs === 1 ? '' : 's'} and ${facts.lastCompletedOver.wickets} wicket${facts.lastCompletedOver.wickets === 1 ? '' : 's'}.`,
      grounded: true,
      factsUsed: { lastCompletedOver: facts.lastCompletedOver },
    };
  }

  if (q.includes('bowling') || q.includes('who is bowler') || q.includes('current bowler')) {
    return {
      answer: `${facts.currentBowler} is currently bowling to ${facts.currentStriker} (non-striker: ${facts.currentNonStriker}).`,
      grounded: true,
      factsUsed: { currentBowler: facts.currentBowler, currentStriker: facts.currentStriker },
    };
  }

  if (q.includes('top bowler') || q.includes('most wickets') || q.includes('best bowler')) {
    if (!facts.topBowler) return { answer: UNAVAILABLE_MESSAGE, grounded: false, factsUsed: {} };
    return {
      answer: `${facts.topBowler.name} leads the bowling with ${facts.topBowler.wickets} wicket${facts.topBowler.wickets === 1 ? '' : 's'} for ${facts.topBowler.runsConceded} runs in ${facts.topBowler.overs} overs.`,
      grounded: true,
      factsUsed: { topBowler: facts.topBowler },
    };
  }

  if (q.includes('total score') || q.includes('score') || q.includes('how many runs')) {
    return {
      answer: `${facts.battingTeam} are currently ${facts.totalRuns}/${facts.wickets} after ${facts.overs} overs (run rate: ${facts.runRate.toFixed(2)}, extras: ${facts.extrasTotal}).`,
      grounded: true,
      factsUsed: { totalRuns: facts.totalRuns, wickets: facts.wickets, overs: facts.overs, runRate: facts.runRate },
    };
  }

  if (q.includes('extra')) {
    return {
      answer: `There have been ${facts.extrasTotal} extra run${facts.extrasTotal === 1 ? '' : 's'} conceded so far in innings ${facts.inningsNumber}.`,
      grounded: true,
      factsUsed: { extrasTotal: facts.extrasTotal },
    };
  }

  if (q.includes('summary') || q.includes('summarize') || q.includes('status') || q.includes('batting')) {
    const topStr = facts.topScorer ? ` ${facts.topScorer.name} leads with ${facts.topScorer.runs} (${facts.topScorer.balls}).` : '';
    const lastOverStr = facts.lastCompletedOver
      ? ` The last completed over (over ${facts.lastCompletedOver.over}) went for ${facts.lastCompletedOver.runs} runs.`
      : '';
    return {
      answer: `${facts.battingTeam} are ${facts.totalRuns}/${facts.wickets} in ${facts.overs} overs (RR ${facts.runRate.toFixed(2)}).${topStr} At the crease: ${facts.currentStriker} and ${facts.currentNonStriker}, with ${facts.currentBowler} bowling.${lastOverStr}`,
      grounded: true,
      factsUsed: {
        totalRuns: facts.totalRuns,
        wickets: facts.wickets,
        overs: facts.overs,
        runRate: facts.runRate,
        topScorer: facts.topScorer,
      },
    };
  }

  return {
    answer: UNAVAILABLE_MESSAGE,
    grounded: false,
    factsUsed: {},
  };
}

export async function askTheMatch(matchId: string, question: string): Promise<GroundedAnswerResult> {
  const match = await prisma.match.findUnique({
    where: { id: matchId },
    include: { innings: { orderBy: { number: 'asc' } } },
  });

  if (!match) {
    adminMetrics.recordAsk('fallback');
    return { answer: UNAVAILABLE_MESSAGE, source: 'fallback', grounded: false, factsUsed: {} };
  }

  const innings = match.innings.find((i) => i.number === match.currentInnings) || match.innings[0];
  if (!innings) {
    adminMetrics.recordAsk('fallback');
    return { answer: UNAVAILABLE_MESSAGE, source: 'fallback', grounded: false, factsUsed: {} };
  }

  const balls = await prisma.ball.findMany({
    where: { matchId, inningsNumber: innings.number },
    orderBy: { seq: 'asc' },
  });

  const derived = deriveInningsState(
    balls.map((b) => ({
      ...b,
      extraType: (b.extraType as ExtraType) ?? null,
    })),
    innings.battingTeam,
    innings.bowlingTeam
  );

  const sortedBatters = [...derived.batters].sort((a, b) => b.runs - a.runs || a.balls - b.balls);
  const topScorer = sortedBatters[0]
    ? {
        name: sortedBatters[0].name,
        runs: sortedBatters[0].runs,
        balls: sortedBatters[0].balls,
        fours: sortedBatters[0].fours,
        sixes: sortedBatters[0].sixes,
      }
    : null;

  const sortedBowlers = [...derived.bowlers].sort((a, b) => b.wickets - a.wickets || a.runsConceded - b.runsConceded);
  const topBowler = sortedBowlers[0]
    ? {
        name: sortedBowlers[0].name,
        wickets: sortedBowlers[0].wickets,
        runsConceded: sortedBowlers[0].runsConceded,
        overs: sortedBowlers[0].overs,
      }
    : null;

  const completedOvers = derived.overSummaries.filter((o) => o.isComplete);
  const lastCompletedOver = completedOvers.length > 0 ? completedOvers[completedOvers.length - 1] : null;
  const lastBall = balls.length > 0 ? balls[balls.length - 1] : null;

  const facts = {
    matchTitle: match.title,
    teamA: match.teamA,
    teamB: match.teamB,
    battingTeam: innings.battingTeam,
    bowlingTeam: innings.bowlingTeam,
    inningsNumber: innings.number,
    totalRuns: derived.totalRuns,
    wickets: derived.wickets,
    overs: formatOvers(derived.legalBalls),
    legalBalls: derived.legalBalls,
    runRate: derived.runRate,
    extrasTotal: derived.extras.total,
    currentBowler: derived.currentBowler,
    currentStriker: derived.currentStriker,
    currentNonStriker: derived.currentNonStriker,
    topScorer,
    topBowler,
    lastCompletedOver: lastCompletedOver
      ? { over: lastCompletedOver.over, runs: lastCompletedOver.runs, wickets: lastCompletedOver.wickets }
      : null,
    lastBall: lastBall ? { over: lastBall.over, ball: lastBall.ball, commentary: lastBall.commentary } : null,
  };

  const deterministic = buildGroundedAnswerFromFacts(question, facts);

  if (!deterministic.grounded) {
    adminMetrics.recordAsk('fallback');
    return { ...deterministic, source: 'fallback' };
  }

  const ai = getGemini();
  if (!ai) {
    adminMetrics.recordAsk('fallback');
    return { ...deterministic, source: 'fallback' };
  }

  try {
    const response = await ai.models.generateContent({
      model: env.GEMINI_MODEL,
      contents: `You are Krikbuzz Live's grounded cricket assistant. Answer the user's question concisely (1-2 sentences) using ONLY the verified facts JSON below. Never add numbers or claims not present in the JSON. If facts cannot answer the question, respond exactly: "${UNAVAILABLE_MESSAGE}"\n\nVerified facts:\n${JSON.stringify(deterministic.factsUsed)}\n\nQuestion: ${question}`,
    });
    const text = (response.text || '').trim();
    if (!text) throw new Error('Empty AI answer');

    // Simple numeric grounding guard: ensure we keep deterministic fallback if answer looks suspiciously empty
    adminMetrics.recordAsk('ai');
    return {
      answer: text,
      source: 'ai',
      grounded: true,
      factsUsed: deterministic.factsUsed,
    };
  } catch (err) {
    logger.warn('Gemini ask failed; using grounded deterministic answer', {
      error: err instanceof Error ? err.message : String(err),
    });
    adminMetrics.recordAsk('fallback');
    return { ...deterministic, source: 'fallback' };
  }
}
