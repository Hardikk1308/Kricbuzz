import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { env } from './config/env';
import healthRouter from './routes/health';
import authRouter from './routes/auth';
import matchesRouter from './routes/matches';
import adminRouter from './routes/admin';
import { errorHandler, notFoundHandler } from './middleware/errorHandler';

export function createApp() {
  const app = express();

  app.use(helmet({ contentSecurityPolicy: false }));
  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin || env.NODE_ENV !== 'production') {
          callback(null, true);
          return;
        }
        const normalized = origin.trim().replace(/\/+$/, '').toLowerCase();
        if (
          env.CORS_ORIGINS.includes('*') ||
          env.CORS_ORIGINS.includes(normalized) ||
          normalized.endsWith('.netlify.app')
        ) {
          callback(null, true);
          return;
        }
        callback(new Error(`Not allowed by CORS: ${origin}`));
      },
      credentials: true,
    })
  );
  app.use(express.json({ limit: '1mb' }));

  app.use('/api/health', healthRouter);
  app.use('/api/auth', authRouter);
  app.use('/api/matches', matchesRouter);
  app.use('/api/admin', adminRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
