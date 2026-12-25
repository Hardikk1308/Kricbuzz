import { prisma } from '../db/prisma';
import { AppError } from '../middleware/errorHandler';
import { PredictionBucket, scorePrediction } from './cricketEngine';
import { wsServer } from './wsServer';

export async function createPrediction(params: {
  userId: string;
  matchId: string;
  innings: number;
  over: number;
  bucket: PredictionBucket;
}) {
  const { userId, matchId, innings, over, bucket } = params;

  return prisma.$transaction(async (tx) => {
    const match = await tx.match.findUnique({ where: { id: matchId } });
    if (!match) {
      throw new AppError(404, `Match '${matchId}' not found`);
    }

    if (innings < 1 || innings > 2) {
      throw new AppError(400, 'Innings must be 1 or 2');
    }

    if (over < 1 || over > match.totalOvers) {
      throw new AppError(400, `Over must be between 1 and ${match.totalOvers}`);
    }

    // Lock check: once ANY delivery of the target over exists, predictions are locked
    const existingDelivery = await tx.ball.findFirst({
      where: {
        matchId,
        inningsNumber: innings,
        over,
      },
      select: { id: true, seq: true },
    });

    if (existingDelivery) {
      throw new AppError(409, `Predictions for innings ${innings}, over ${over} are locked because the over has already started.`);
    }

    // Duplicate check
    const existing = await tx.prediction.findUnique({
      where: {
        userId_matchId_innings_over: {
          userId,
          matchId,
          innings,
          over,
        },
      },
    });

    if (existing) {
      throw new AppError(409, `You have already submitted a prediction for innings ${innings}, over ${over}.`);
    }

    try {
      return await tx.prediction.create({
        data: {
          userId,
          matchId,
          innings,
          over,
          bucket,
        },
      });
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code;
      if (code === 'P2002') {
        throw new AppError(409, `You have already submitted a prediction for innings ${innings}, over ${over}.`);
      }
      throw err;
    }
  });
}

export async function scoreCompletedOver(matchId: string, innings: number, over: number): Promise<number> {
  const overBalls = await prisma.ball.findMany({
    where: { matchId, inningsNumber: innings, over },
  });

  const legalCount = overBalls.filter((b) => b.isLegal).length;
  if (legalCount < 6) {
    return 0;
  }

  const actualRuns = overBalls.reduce((sum, b) => sum + b.totalRuns, 0);

  const pendingPredictions = await prisma.prediction.findMany({
    where: {
      matchId,
      innings,
      over,
      result: { is: null },
    },
  });

  if (pendingPredictions.length === 0) return 0;

  let scoredCount = 0;
  await prisma.$transaction(async (tx) => {
    for (const pred of pendingPredictions) {
      const scored = scorePrediction(pred.bucket as PredictionBucket, actualRuns);
      try {
        await tx.predictionResult.create({
          data: {
            predictionId: pred.id,
            userId: pred.userId,
            matchId,
            innings,
            over,
            predictedBucket: pred.bucket,
            actualBucket: scored.actualBucket,
            actualRuns,
            points: scored.points,
            outcome: scored.outcome,
          },
        });
        scoredCount += 1;
      } catch (err: unknown) {
        if ((err as { code?: string })?.code === 'P2002') {
          continue;
        }
        throw err;
      }
    }
  });

  if (scoredCount > 0) {
    await wsServer.broadcast(matchId, {
      type: 'prediction_scored',
      data: { matchId, innings, over, actualRuns, scoredCount },
    });
  }

  return scoredCount;
}

export async function getLeaderboard(matchId: string) {
  const match = await prisma.match.findUnique({ where: { id: matchId }, select: { id: true } });
  if (!match) throw new AppError(404, `Match '${matchId}' not found`);

  const results = await prisma.predictionResult.findMany({
    where: { matchId },
    include: {
      user: {
        select: { id: true, name: true, email: true },
      },
    },
  });

  const statsMap = new Map<
    string,
    {
      userId: string;
      username: string;
      totalPoints: number;
      correctPredictions: number;
      totalPredictions: number;
    }
  >();

  for (const r of results) {
    let entry = statsMap.get(r.userId);
    if (!entry) {
      entry = {
        userId: r.userId,
        username: r.user.name,
        totalPoints: 0,
        correctPredictions: 0,
        totalPredictions: 0,
      };
      statsMap.set(r.userId, entry);
    }
    entry.totalPoints += r.points;
    entry.totalPredictions += 1;
    if (r.outcome === 'exact') {
      entry.correctPredictions += 1;
    }
  }

  const ranked = Array.from(statsMap.values())
    .sort((a, b) => {
      if (b.totalPoints !== a.totalPoints) return b.totalPoints - a.totalPoints;
      if (b.correctPredictions !== a.correctPredictions) return b.correctPredictions - a.correctPredictions;
      return a.username.localeCompare(b.username);
    })
    .map((entry, idx) => ({
      rank: idx + 1,
      userId: entry.userId,
      username: entry.username,
      totalPoints: entry.totalPoints,
      correctPredictions: entry.correctPredictions,
      totalPredictions: entry.totalPredictions,
      accuracy:
        entry.totalPredictions > 0
          ? Number(((entry.correctPredictions * 100) / entry.totalPredictions).toFixed(1))
          : 0,
    }));

  return ranked;
}

export async function getUserPredictions(matchId: string, userId: string) {
  return prisma.prediction.findMany({
    where: { matchId, userId },
    include: { result: true },
    orderBy: [{ innings: 'desc' }, { over: 'desc' }],
  });
}
