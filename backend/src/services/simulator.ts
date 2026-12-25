import { env } from '../config/env';
import { logger } from '../config/logger';
import { recordAndBroadcastNextBall } from './matchService';

class MatchSimulator {
  private timers = new Map<string, NodeJS.Timeout>();
  private startedAt = new Map<string, string>();
  private deliveredCount = new Map<string, number>();

  start(matchId: string, intervalMs: number = env.SIMULATOR_INTERVAL_MS): void {
    if (this.timers.has(matchId)) {
      return;
    }

    const safeInterval = Math.min(Math.max(intervalMs, 500), 10000);
    this.startedAt.set(matchId, new Date().toISOString());
    if (!this.deliveredCount.has(matchId)) {
      this.deliveredCount.set(matchId, 0);
    }

    const timer = setInterval(() => {
      void recordAndBroadcastNextBall(matchId)
        .then((ball) => {
          if (ball) {
            this.deliveredCount.set(matchId, (this.deliveredCount.get(matchId) || 0) + 1);
          }
        })
        .catch((err) => {
          logger.error('Simulator tick failed', { matchId, error: String(err) });
        });
    }, safeInterval);

    this.timers.set(matchId, timer);
    logger.info('Match simulator started', { matchId, intervalMs: safeInterval });
  }

  stop(matchId: string): boolean {
    const timer = this.timers.get(matchId);
    if (!timer) return false;
    clearInterval(timer);
    this.timers.delete(matchId);
    logger.info('Match simulator stopped', { matchId });
    return true;
  }

  stopAll(): void {
    for (const [matchId, timer] of this.timers.entries()) {
      clearInterval(timer);
      logger.info('Match simulator stopped on shutdown', { matchId });
    }
    this.timers.clear();
  }

  isRunning(matchId: string): boolean {
    return this.timers.has(matchId);
  }

  getStatus() {
    const running: Array<{ matchId: string; startedAt: string | null; deliveredCount: number }> = [];
    for (const matchId of this.timers.keys()) {
      running.push({
        matchId,
        startedAt: this.startedAt.get(matchId) || null,
        deliveredCount: this.deliveredCount.get(matchId) || 0,
      });
    }
    return {
      running,
      totalRunning: running.length,
    };
  }
}

export const simulator = new MatchSimulator();
