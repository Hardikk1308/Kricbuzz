import { EventEmitter } from 'events';
import Redis from 'ioredis';
import { env } from '../config/env';
import { logger } from '../config/logger';

export type PubSubHandler = (channel: string, message: string) => void;

class RedisPubSubManager {
  private pub: Redis | null = null;
  private sub: Redis | null = null;
  private localBus = new EventEmitter();
  private mode: 'redis' | 'memory' = 'memory';
  private handlers = new Map<string, Set<PubSubHandler>>();
  private initialized = false;

  constructor() {
    this.localBus.setMaxListeners(100);
  }

  async init(): Promise<void> {
    if (this.initialized) return;
    this.initialized = true;

    if (!env.REDIS_URL) {
      this.mode = 'memory';
      logger.info('Redis URL not configured; using single-instance in-memory Pub/Sub mode');
      return;
    }

    try {
      const pubClient = new Redis(env.REDIS_URL, {
        lazyConnect: true,
        maxRetriesPerRequest: 1,
        enableOfflineQueue: false,
        connectTimeout: 2000,
        retryStrategy: () => null,
      });
      const subClient = new Redis(env.REDIS_URL, {
        lazyConnect: true,
        maxRetriesPerRequest: 1,
        enableOfflineQueue: false,
        connectTimeout: 2000,
        retryStrategy: () => null,
      });

      pubClient.on('error', () => {
        // Handled cleanly during connect fallback
      });
      subClient.on('error', () => {
        // Handled cleanly during connect fallback
      });

      await Promise.all([pubClient.connect(), subClient.connect()]);

      this.pub = pubClient;
      this.sub = subClient;
      this.mode = 'redis';

      this.sub.on('message', (channel, message) => {
        const listeners = this.handlers.get(channel);
        if (!listeners) return;
        for (const fn of listeners) {
          try {
            fn(channel, message);
          } catch (err) {
            logger.error('PubSub listener error', { channel, error: String(err) });
          }
        }
      });

      logger.info('Connected to Redis Pub/Sub', { url: env.REDIS_URL.replace(/\/\/.*@/, '//***@') });
    } catch (err) {
      this.mode = 'memory';
      this.pub = null;
      this.sub = null;
      logger.warn('Redis unavailable; falling back to single-instance in-memory Pub/Sub mode', {
        reason: err instanceof Error ? err.message : String(err),
      });
    }
  }

  getMode(): 'redis' | 'memory' {
    return this.mode;
  }

  async subscribe(channel: string, handler: PubSubHandler): Promise<void> {
    let set = this.handlers.get(channel);
    const isFirst = !set;
    if (!set) {
      set = new Set();
      this.handlers.set(channel, set);
    }
    set.add(handler);

    if (this.mode === 'redis' && this.sub && isFirst) {
      await this.sub.subscribe(channel);
    } else if (this.mode === 'memory') {
      this.localBus.on(channel, (message: string) => handler(channel, message));
    }
  }

  async publish(channel: string, payload: unknown): Promise<void> {
    const serialized = JSON.stringify(payload);
    if (this.mode === 'redis' && this.pub) {
      await this.pub.publish(channel, serialized);
      return;
    }
    this.localBus.emit(channel, serialized);
  }

  async close(): Promise<void> {
    const closers: Promise<unknown>[] = [];
    if (this.pub) closers.push(this.pub.quit().catch(() => undefined));
    if (this.sub) closers.push(this.sub.quit().catch(() => undefined));
    await Promise.all(closers);
    this.localBus.removeAllListeners();
    this.handlers.clear();
    this.initialized = false;
  }
}

export const pubSub = new RedisPubSubManager();
