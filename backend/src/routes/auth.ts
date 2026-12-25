import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { prisma } from '../db/prisma';
import { validateBody } from '../middleware/validate';
import { requireAuth, signToken } from '../middleware/auth';
import { AppError } from '../middleware/errorHandler';

const router = Router();

const signupSchema = z.object({
  email: z.string().email('Valid email is required'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
  name: z.string().min(2, 'Name must be at least 2 characters').max(80),
});

const loginSchema = z.object({
  email: z.string().email('Valid email is required'),
  password: z.string().min(1, 'Password is required'),
});

router.post('/signup', validateBody(signupSchema), async (req, res, next) => {
  try {
    const email = (req.body.email as string).toLowerCase().trim();
    const password = req.body.password as string;
    const name = (req.body.name as string).trim();

    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) {
      throw new AppError(409, 'An account with this email already exists');
    }

    const passwordHash = await bcrypt.hash(password, 10);

    // Strictly hardcode role: 'fan' — never trust any role field supplied by the client
    const user = await prisma.user.create({
      data: {
        email,
        passwordHash,
        name,
        role: 'fan',
      },
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
      },
    });

    const token = signToken({
      id: user.id,
      email: user.email,
      name: user.name,
      role: 'fan',
    });

    res.status(201).json({ token, user });
  } catch (err) {
    next(err);
  }
});

router.post('/login', validateBody(loginSchema), async (req, res, next) => {
  try {
    const email = (req.body.email as string).toLowerCase().trim();
    const password = req.body.password as string;

    const user = await prisma.user.findUnique({ where: { email } });
    if (!user) {
      throw new AppError(401, 'Invalid email or password');
    }

    const valid = await bcrypt.compare(password, user.passwordHash);
    if (!valid) {
      throw new AppError(401, 'Invalid email or password');
    }

    const role: 'admin' | 'fan' = user.role === 'admin' ? 'admin' : 'fan';
    const safeUser = {
      id: user.id,
      email: user.email,
      name: user.name,
      role,
    };

    const token = signToken(safeUser);
    res.json({ token, user: safeUser });
  } catch (err) {
    next(err);
  }
});

router.get('/me', requireAuth, async (req, res, next) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user!.id },
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        createdAt: true,
      },
    });
    if (!user) {
      throw new AppError(404, 'User not found');
    }

    const results = await prisma.predictionResult.findMany({
      where: { userId: user.id },
      select: { points: true, outcome: true },
    });

    const totalPoints = results.reduce((sum, r) => sum + r.points, 0);
    const correctPredictions = results.filter((r) => r.outcome === 'exact').length;
    const totalPredictions = results.length;

    res.json({
      user,
      stats: {
        totalPoints,
        correctPredictions,
        totalPredictions,
        accuracy:
          totalPredictions > 0
            ? Number(((correctPredictions * 100) / totalPredictions).toFixed(1))
            : 0,
      },
    });
  } catch (err) {
    next(err);
  }
});

export default router;
