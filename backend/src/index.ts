import http from 'http';
import { createApp } from './app';
import { env } from './config/env';
import { logger } from './config/logger';
import { prisma } from './db/prisma';
import { pubSub } from './services/redisPubSub';
import { wsServer } from './services/wsServer';
import { simulator } from './services/simulator';

async function bootstrap() {
  await prisma.$connect();
  await pubSub.init();

  const app = createApp();
  const server = http.createServer(app);
  wsServer.attach(server);

  server.listen(env.PORT, () => {
    logger.info('Krikbuzz Live backend listening', {
      port: env.PORT,
      env: env.NODE_ENV,
      pubSubMode: pubSub.getMode(),
      geminiConfigured: Boolean(env.GEMINI_API_KEY),
    });
  });

  if (env.SIMULATOR_AUTO_START) {
    const demo = await prisma.match.findUnique({ where: { id: 'demo' }, select: { id: true } });
    if (demo) {
      simulator.start('demo', env.SIMULATOR_INTERVAL_MS);
    } else {
      logger.warn('Demo match not found in database; run seed script before auto-starting simulator');
    }
  }

  let shuttingDown = false;
  const shutdown = async (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    logger.info('Graceful shutdown initiated', { signal });
    simulator.stopAll();
    await wsServer.close();
    await pubSub.close();
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await prisma.$disconnect();
    process.exit(0);
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
}

bootstrap().catch((err) => {
  logger.error('Failed to start backend', { error: err instanceof Error ? err.message : String(err) });
  process.exit(1);
});
