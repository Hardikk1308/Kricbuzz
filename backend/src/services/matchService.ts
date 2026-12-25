import { prisma } from '../db/prisma';
import { AppError } from '../middleware/errorHandler';
import { deriveInningsState, ExtraType, simulateNextDelivery } from './cricketEngine';
import { generateBallCommentaryAsync } from './aiService';
import { scoreCompletedOver } from './predictionService';
import { wsServer, WsBallEvent } from './wsServer';
import { logger } from '../config/logger';

// Simple short-TTL in-memory cache for match reads to reduce DB load under heavy traffic
interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}
const matchDetailCache = new Map<string, CacheEntry<unknown>>();
const CACHE_TTL_MS = 1000;

export function invalidateMatchCache(matchId: string): void {
  matchDetailCache.delete(matchId);
}

export async function listMatches() {
  const matches = await prisma.match.findMany({
    include: { innings: { orderBy: { number: 'asc' } } },
    orderBy: [{ status: 'asc' }, { startTime: 'asc' }],
  });

  return matches.map((m) => {
    const activeInnings = m.innings.find((i) => i.number === m.currentInnings) || m.innings[0];
    return {
      id: m.id,
      title: m.title,
      shortTitle: m.shortTitle,
      venue: m.venue,
      format: m.format,
      status: m.status,
      teamA: m.teamA,
      teamACode: m.teamACode,
      teamAColor: m.teamAColor,
      teamB: m.teamB,
      teamBCode: m.teamBCode,
      teamBColor: m.teamBColor,
      totalOvers: m.totalOvers,
      currentInnings: m.currentInnings,
      lastSeq: m.lastSeq,
      isDemo: m.isDemo,
      tossInfo: m.tossInfo,
      statusText: m.statusText,
      startTime: m.startTime.toISOString(),
      score: activeInnings
        ? {
            battingTeam: activeInnings.battingTeam,
            runs: activeInnings.totalRuns,
            wickets: activeInnings.wickets,
            legalBalls: activeInnings.legalBalls,
            overs: `${Math.floor(activeInnings.legalBalls / 6)}.${activeInnings.legalBalls % 6}`,
            runRate:
              activeInnings.legalBalls > 0
                ? Number(((activeInnings.totalRuns * 6) / activeInnings.legalBalls).toFixed(2))
                : 0,
            target: activeInnings.target,
          }
        : null,
    };
  });
}

export async function getMatchDetail(matchId: string) {
  const cached = matchDetailCache.get(matchId);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.value;
  }

  const match = await prisma.match.findUnique({
    where: { id: matchId },
    include: { innings: { orderBy: { number: 'asc' } } },
  });

  if (!match) {
    throw new AppError(404, `Match '${matchId}' not found`);
  }

  const balls = await prisma.ball.findMany({
    where: { matchId },
    orderBy: { seq: 'asc' },
  });

  const inningsDetails = match.innings.map((inn) => {
    const innBalls = balls.filter((b) => b.inningsNumber === inn.number);
    const derived = deriveInningsState(
      innBalls.map((b) => ({
        ...b,
        extraType: (b.extraType as ExtraType) ?? null,
      })),
      inn.battingTeam,
      inn.bowlingTeam
    );

    return {
      number: inn.number,
      battingTeam: inn.battingTeam,
      bowlingTeam: inn.bowlingTeam,
      target: inn.target,
      status: inn.status,
      ...derived,
    };
  });

  const currentInningsDetail =
    inningsDetails.find((i) => i.number === match.currentInnings) || inningsDetails[0] || null;

  const recentBalls = balls
    .slice(-24)
    .reverse()
    .map((b) => ({
      id: b.id,
      matchId: b.matchId,
      innings: b.inningsNumber,
      seq: b.seq,
      over: b.over,
      ball: b.ball,
      batter: b.batter,
      bowler: b.bowler,
      runs: b.runs,
      extras: b.extras,
      extraType: b.extraType,
      totalRuns: b.totalRuns,
      wicket: b.wicket,
      wicketType: b.wicketType,
      dismissedBatter: b.dismissedBatter,
      isLegal: b.isLegal,
      commentary: b.commentary,
      commentarySource: b.commentarySource,
      timestamp: b.timestamp.toISOString(),
    }));

  const currentOverNumber = currentInningsDetail ? Math.floor(currentInningsDetail.legalBalls / 6) + 1 : 1;
  const nextPredictableOver =
    currentInningsDetail &&
    balls.some((b) => b.inningsNumber === match.currentInnings && b.over === currentOverNumber)
      ? currentOverNumber + 1
      : currentOverNumber;

  const result = {
    id: match.id,
    title: match.title,
    shortTitle: match.shortTitle,
    venue: match.venue,
    format: match.format,
    status: match.status,
    teamA: match.teamA,
    teamACode: match.teamACode,
    teamAColor: match.teamAColor,
    teamB: match.teamB,
    teamBCode: match.teamBCode,
    teamBColor: match.teamBColor,
    totalOvers: match.totalOvers,
    currentInnings: match.currentInnings,
    lastSeq: match.lastSeq,
    isDemo: match.isDemo,
    tossInfo: match.tossInfo,
    statusText: match.statusText,
    startTime: match.startTime.toISOString(),
    currentOverNumber,
    nextPredictableOver,
    innings: inningsDetails,
    activeInnings: currentInningsDetail,
    recentBalls,
  };

  matchDetailCache.set(matchId, { value: result, expiresAt: Date.now() + CACHE_TTL_MS });
  return result;
}

export async function getBallsSince(matchId: string, since: number) {
  const match = await prisma.match.findUnique({ where: { id: matchId }, select: { id: true } });
  if (!match) {
    throw new AppError(404, `Match '${matchId}' not found`);
  }

  const balls = await prisma.ball.findMany({
    where: {
      matchId,
      seq: { gt: since },
    },
    orderBy: { seq: 'asc' },
  });

  return balls.map((b) => ({
    id: b.id,
    matchId: b.matchId,
    innings: b.inningsNumber,
    seq: b.seq,
    over: b.over,
    ball: b.ball,
    batter: b.batter,
    bowler: b.bowler,
    runs: b.runs,
    extras: b.extras,
    extraType: b.extraType,
    totalRuns: b.totalRuns,
    wicket: b.wicket,
    wicketType: b.wicketType,
    dismissedBatter: b.dismissedBatter,
    isLegal: b.isLegal,
    commentary: b.commentary,
    commentarySource: b.commentarySource,
    timestamp: b.timestamp.toISOString(),
  }));
}

let inFlightSimulation = new Set<string>();

export async function recordAndBroadcastNextBall(matchId: string) {
  if (inFlightSimulation.has(matchId)) {
    return null;
  }
  inFlightSimulation.add(matchId);

  try {
    const match = await prisma.match.findUnique({
      where: { id: matchId },
      include: { innings: { orderBy: { number: 'asc' } } },
    });

    if (!match) {
      throw new AppError(404, `Match '${matchId}' not found`);
    }

    let currentInnings = match.innings.find((i) => i.number === match.currentInnings);
    if (!currentInnings) {
      currentInnings = await prisma.innings.create({
        data: {
          matchId,
          number: match.currentInnings,
          battingTeam: match.teamA,
          bowlingTeam: match.teamB,
          status: 'IN_PROGRESS',
        },
      });
    }

    const existingBalls = await prisma.ball.findMany({
      where: { matchId, inningsNumber: currentInnings.number },
      orderBy: { seq: 'asc' },
    });

    const maxLegalBalls = match.totalOvers * 6;
    const isInningsDone = currentInnings.wickets >= 10 || currentInnings.legalBalls >= maxLegalBalls;

    if (isInningsDone) {
      if (match.currentInnings === 1) {
        const target = currentInnings.totalRuns + 1;
        await prisma.$transaction([
          prisma.innings.update({
            where: { id: currentInnings.id },
            data: { status: 'COMPLETED' },
          }),
          prisma.innings.upsert({
            where: { matchId_number: { matchId, number: 2 } },
            update: {
              totalRuns: 0,
              wickets: 0,
              legalBalls: 0,
              extrasWides: 0,
              extrasNoBalls: 0,
              extrasByes: 0,
              extrasLegByes: 0,
              target,
              status: 'IN_PROGRESS',
            },
            create: {
              matchId,
              number: 2,
              battingTeam: match.teamB,
              bowlingTeam: match.teamA,
              target,
              status: 'IN_PROGRESS',
            },
          }),
          prisma.match.update({
            where: { id: matchId },
            data: {
              currentInnings: 2,
              status: 'LIVE',
              statusText: `${match.teamB} need ${target} runs to win`,
            },
          }),
        ]);
        invalidateMatchCache(matchId);
        return recordAndBroadcastNextBall(matchId);
      } else {
        // Keep demo match ALWAYS LIVE by starting a fresh match cycle
        await prisma.$transaction([
          prisma.ball.deleteMany({ where: { matchId } }),
          prisma.predictionResult.deleteMany({ where: { matchId } }),
          prisma.prediction.deleteMany({ where: { matchId } }),
          prisma.innings.deleteMany({ where: { matchId } }),
          prisma.innings.create({
            data: {
              matchId,
              number: 1,
              battingTeam: match.teamA,
              bowlingTeam: match.teamB,
              status: 'IN_PROGRESS',
            },
          }),
          prisma.match.update({
            where: { id: matchId },
            data: {
              currentInnings: 1,
              lastSeq: 0,
              status: 'LIVE',
              statusText: `${match.teamA} batting — New live innings started`,
            },
          }),
        ]);
        invalidateMatchCache(matchId);
        await wsServer.broadcast(matchId, { type: 'match_reset', data: { matchId } });
        logger.info('Demo match rolled over to keep it always live', { matchId });
        return null;
      }
    }

    const derived = deriveInningsState(
      existingBalls.map((b) => ({
        ...b,
        extraType: (b.extraType as ExtraType) ?? null,
      })),
      currentInnings.battingTeam,
      currentInnings.bowlingTeam
    );

    const delivery = simulateNextDelivery(derived);

    const createdBall = await prisma.$transaction(async (tx) => {
      const freshMatch = await tx.match.findUnique({ where: { id: matchId }, select: { lastSeq: true } });
      const nextSeq = (freshMatch?.lastSeq ?? 0) + 1;

      const ball = await tx.ball.create({
        data: {
          matchId,
          inningsNumber: currentInnings!.number,
          seq: nextSeq,
          over: delivery.over,
          ball: delivery.ball,
          batter: delivery.batter,
          bowler: delivery.bowler,
          runs: delivery.runs,
          extras: delivery.extras,
          extraType: delivery.extraType,
          totalRuns: delivery.totalRuns,
          wicket: delivery.wicket,
          wicketType: delivery.wicketType,
          dismissedBatter: delivery.dismissedBatter,
          isLegal: delivery.isLegal,
          commentary: delivery.commentary,
          commentarySource: 'pending',
        },
      });

      await tx.commentary.create({
        data: {
          ballId: ball.id,
          matchId,
          seq: nextSeq,
          text: delivery.commentary,
          source: 'pending',
        },
      });

      await tx.innings.update({
        where: { id: currentInnings!.id },
        data: {
          totalRuns: { increment: delivery.totalRuns },
          wickets: { increment: delivery.wicket ? 1 : 0 },
          legalBalls: { increment: delivery.isLegal ? 1 : 0 },
          extrasWides: { increment: delivery.extraType === 'wide' ? delivery.extras : 0 },
          extrasNoBalls: { increment: delivery.extraType === 'noball' ? delivery.extras : 0 },
          extrasByes: { increment: delivery.extraType === 'bye' ? delivery.extras : 0 },
          extrasLegByes: { increment: delivery.extraType === 'legbye' ? delivery.extras : 0 },
        },
      });

      const newTotal = currentInnings!.totalRuns + delivery.totalRuns;
      const newWickets = currentInnings!.wickets + (delivery.wicket ? 1 : 0);
      const statusText =
        currentInnings!.target && newTotal < currentInnings!.target
          ? `${currentInnings!.battingTeam} need ${currentInnings!.target - newTotal} runs`
          : `${currentInnings!.battingTeam} ${newTotal}/${newWickets} — Live`;

      await tx.match.update({
        where: { id: matchId },
        data: { lastSeq: nextSeq, status: 'LIVE', statusText },
      });

      return ball;
    });

    invalidateMatchCache(matchId);

    // 1. Immediately broadcast over WebSocket (never wait for Gemini)
    const wsEvent: WsBallEvent = {
      type: 'ball',
      seq: createdBall.seq,
      sentAt: new Date().toISOString(),
      data: {
        id: createdBall.id,
        matchId: createdBall.matchId,
        innings: createdBall.inningsNumber,
        seq: createdBall.seq,
        over: createdBall.over,
        ball: createdBall.ball,
        batter: createdBall.batter,
        bowler: createdBall.bowler,
        runs: createdBall.runs,
        extras: createdBall.extras,
        extraType: createdBall.extraType,
        totalRuns: createdBall.totalRuns,
        wicket: createdBall.wicket,
        wicketType: createdBall.wicketType,
        dismissedBatter: createdBall.dismissedBatter,
        isLegal: createdBall.isLegal,
        commentary: createdBall.commentary,
        commentarySource: createdBall.commentarySource,
        timestamp: createdBall.timestamp.toISOString(),
      },
    };
    await wsServer.broadcast(matchId, wsEvent);

    // 2. Score predictions if this delivery completed the over
    if (delivery.isLegal && delivery.ball === 6) {
      void scoreCompletedOver(matchId, createdBall.inningsNumber, createdBall.over).catch((err) => {
        logger.error('Failed to score completed over predictions', { matchId, error: String(err) });
      });
    }

    // 3. Asynchronously generate AI commentary and push update
    void generateBallCommentaryAsync({
      ballId: createdBall.id,
      matchId,
      seq: createdBall.seq,
      over: createdBall.over,
      ball: createdBall.ball,
      batter: createdBall.batter,
      bowler: createdBall.bowler,
      runs: createdBall.runs,
      extras: createdBall.extras,
      extraType: (createdBall.extraType as ExtraType) ?? null,
      wicket: createdBall.wicket,
      wicketType: createdBall.wicketType,
    }).then(async (commentary) => {
      try {
        await prisma.$transaction([
          prisma.ball.update({
            where: { id: createdBall.id },
            data: {
              commentary: commentary.text,
              commentarySource: commentary.source,
            },
          }),
          prisma.commentary.update({
            where: { ballId: createdBall.id },
            data: {
              text: commentary.text,
              source: commentary.source,
              model: commentary.model,
            },
          }),
        ]);
        invalidateMatchCache(matchId);
        await wsServer.broadcast(matchId, {
          type: 'commentary_update',
          seq: createdBall.seq,
          data: {
            matchId,
            seq: createdBall.seq,
            commentary: commentary.text,
            commentarySource: commentary.source,
          },
        });
      } catch (err) {
        logger.warn('Failed to persist async commentary update', { seq: createdBall.seq, error: String(err) });
      }
    });

    return wsEvent.data;
  } finally {
    inFlightSimulation.delete(matchId);
  }
}
