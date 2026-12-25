import { PrismaClient } from '@prisma/client';
import { env } from '../config/env';

declare global {
  // eslint-disable-next-line no-var
  var __krikbuzzPrisma: PrismaClient | undefined;
}

export const prisma =
  global.__krikbuzzPrisma ??
  new PrismaClient({
    log: env.NODE_ENV === 'development' ? ['error', 'warn'] : ['error'],
  });

if (env.NODE_ENV !== 'production') {
  global.__krikbuzzPrisma = prisma;
}
