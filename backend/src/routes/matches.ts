import { Router } from 'express';
import { z } from 'zod';
import { validateBody } from '../middleware/validate';
import { requireAuth, requireRole } from '../middleware/auth';
import { AppError } from '../middleware/errorHandler';
import { getBallsSince, getMatchDetail, listMatches, recordAndBroadcastNextBall } from '../services/matchService';
import { createPrediction, getLeaderboard, getUserPredictions } from '../services/predictionService';
import { getRecentChatMessages, postChatMessage } from '../services/chatService';
import { askTheMatch } from '../services/aiService';
import { simulator } from '../services/simulator';

const router = Router();

const predictionSchema = z.object({
  innings: z.coerce.number().int().min(1).max(2),
  over: z.coerce.number().int().min(1).max(50),
  bucket: z.enum(['0-5', '6-10', '11+']),
});

const chatSchema = z.object({
  text: z.string().min(1, 'Message cannot be empty').max(500, 'Message too long'),
});

const askSchema = z.object({
  question: z.string().min(2, 'Question is too short').max(300, 'Question is too long'),
});

const simulateSchema = z
  .object({
    action: z.enum(['start', 'stop', 'tick']).optional().default('tick'),
    intervalMs: z.coerce.number().int().min(500).max(10000).optional(),
  })
  .optional()
  .default({ action: 'tick' });

router.get('/', async (_req, res, next) => {
  try {
    const matches = await listMatches();
    res.json({ matches });
  } catch (err) {
    next(err);
  }
});

router.get('/:id', async (req, res, next) => {
  try {
    const match = await getMatchDetail(String(req.params.id));
    res.json(match);
  } catch (err) {
    next(err);
  }
});

router.get('/:id/balls', async (req, res, next) => {
  try {
    const sinceRaw = req.query.since ?? '0';
    const since = Number(sinceRaw);
    if (!Number.isInteger(since) || since < 0) {
      throw new AppError(400, 'Query parameter "since" must be a non-negative integer');
    }
    const balls = await getBallsSince(String(req.params.id), since);
    res.json({ balls });
  } catch (err) {
    next(err);
  }
});

router.get('/:id/leaderboard', async (req, res, next) => {
  try {
    const matchId = String(req.params.id);
    const leaderboard = await getLeaderboard(matchId);
    res.json({ matchId, leaderboard });
  } catch (err) {
    next(err);
  }
});

router.get('/:id/predictions', requireAuth, async (req, res, next) => {
  try {
    const predictions = await getUserPredictions(String(req.params.id), req.user!.id);
    res.json({ predictions });
  } catch (err) {
    next(err);
  }
});

router.post('/:id/predictions', requireAuth, validateBody(predictionSchema), async (req, res, next) => {
  try {
    const prediction = await createPrediction({
      userId: req.user!.id,
      matchId: String(req.params.id),
      innings: req.body.innings,
      over: req.body.over,
      bucket: req.body.bucket,
    });
    res.status(201).json({ prediction });
  } catch (err) {
    next(err);
  }
});

router.get('/:id/chat', async (req, res, next) => {
  try {
    const messages = await getRecentChatMessages(String(req.params.id));
    res.json({ messages });
  } catch (err) {
    next(err);
  }
});

router.post('/:id/chat', requireAuth, validateBody(chatSchema), async (req, res, next) => {
  try {
    const message = await postChatMessage({
      matchId: String(req.params.id),
      userId: req.user!.id,
      userName: req.user!.name,
      text: req.body.text,
    });
    res.status(201).json({ message });
  } catch (err) {
    next(err);
  }
});

router.post('/:id/ask', validateBody(askSchema), async (req, res, next) => {
  try {
    const result = await askTheMatch(String(req.params.id), req.body.question);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

router.post(
  '/:id/simulate',
  requireAuth,
  requireRole('admin'),
  validateBody(simulateSchema),
  async (req, res, next) => {
    try {
      const matchId = String(req.params.id);
      const { action, intervalMs } = req.body as { action: 'start' | 'stop' | 'tick'; intervalMs?: number };

      if (action === 'start') {
        simulator.start(matchId, intervalMs);
        res.json({
          status: 'started',
          matchId,
          running: simulator.isRunning(matchId),
        });
        return;
      }

      if (action === 'stop') {
        const stopped = simulator.stop(matchId);
        res.json({
          status: stopped ? 'stopped' : 'already_stopped',
          matchId,
          running: simulator.isRunning(matchId),
        });
        return;
      }

      const ball = await recordAndBroadcastNextBall(matchId);
      res.status(201).json({
        status: 'simulated',
        matchId,
        ball,
      });
    } catch (err) {
      next(err);
    }
  }
);

export default router;
