import { Router } from 'express';
import { requireAuth, requireRole } from '../middleware/auth';
import { adminMetrics } from '../services/adminMetrics';
import { wsServer } from '../services/wsServer';
import { simulator } from '../services/simulator';
import { isGeminiConfigured } from '../services/aiService';
import { prisma } from '../db/prisma';

const router = Router();

router.get('/status', requireAuth, requireRole('admin'), async (_req, res, next) => {
  try {
    const demoMatch = await prisma.match.findUnique({
      where: { id: 'demo' },
      select: { id: true, lastSeq: true, status: true, currentInnings: true, updatedAt: true },
    });

    const totalUsers = await prisma.user.count();
    const totalBalls = await prisma.ball.count();
    const totalPredictions = await prisma.prediction.count();
    const totalMessages = await prisma.chatMessage.count();
    const blockedMessages = await prisma.chatMessage.count({ where: { moderatedStatus: 'blocked' } });

    res.json({
      match: demoMatch,
      simulator: simulator.getStatus(),
      websocket: wsServer.getStats(),
      geminiConfigured: isGeminiConfigured(),
      totals: {
        users: totalUsers,
        balls: totalBalls,
        predictions: totalPredictions,
        chatMessages: totalMessages,
        blockedMessages,
      },
      ...adminMetrics.getSnapshot(),
    });
  } catch (err) {
    next(err);
  }
});

export default router;
