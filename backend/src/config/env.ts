import 'dotenv/config';
import { z } from 'zod';
import crypto from 'crypto';

const envSchema = z.object({
  PORT: z.coerce.number().int().positive().default(4000),
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  LOG_LEVEL: z.enum(['debug', 'info', 'warn', 'error']).default('info'),
  CORS_ORIGIN: z.string().default('http://localhost:3000'),
  DATABASE_URL: z.string().min(1).default('file:./dev.db'),
  DATABASE_PROVIDER: z.enum(['postgresql', 'sqlite']).default('sqlite'),
  REDIS_URL: z.string().optional().default(''),
  JWT_SECRET: z.string().optional(),
  JWT_EXPIRES_IN: z.string().default('7d'),
  ADMIN_EMAIL: z.string().email().default('admin@krikbuzz.live'),
  ADMIN_PASSWORD: z.string().default('ChangeMeAdmin123!'),
  ADMIN_NAME: z.string().default('Match Admin'),
  SIMULATOR_AUTO_START: z
    .string()
    .optional()
    .transform((v) => (v === undefined ? true : v.toLowerCase() !== 'false')),
  SIMULATOR_INTERVAL_MS: z.coerce.number().int().min(500).max(10000).default(2500),
  GEMINI_API_KEY: z.string().optional().default(''),
  GEMINI_MODEL: z.string().default('gemini-3.5-flash-lite'),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('Invalid environment variables:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

const data = parsed.data;

let jwtSecret = data.JWT_SECRET;
if (!jwtSecret || jwtSecret.length < 16) {
  if (data.NODE_ENV === 'production') {
    console.error('JWT_SECRET must be set to a strong value (16+ chars) in production.');
    process.exit(1);
  }
  jwtSecret = crypto.createHash('sha256').update(`krikbuzz-dev-${process.cwd()}`).digest('hex');
}

export const env = {
  ...data,
  JWT_SECRET: jwtSecret,
  CORS_ORIGINS: data.CORS_ORIGIN.split(',')
    .map((s) => s.trim().replace(/^['"]|['"]$/g, '').replace(/\/+$/, '').toLowerCase())
    .filter(Boolean),
};
