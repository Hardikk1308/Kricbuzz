import { prisma } from '../db/prisma';
import { AppError } from '../middleware/errorHandler';
import { moderateChatMessage } from './aiService';
import { adminMetrics } from './adminMetrics';
import { wsServer } from './wsServer';

const RATE_LIMIT_MAX = 5;
const RATE_LIMIT_WINDOW_MS = 10_000;

const userMessageTimestamps = new Map<string, number[]>();

export function checkChatRateLimit(userId: string, now: number = Date.now()): boolean {
  const windowStart = now - RATE_LIMIT_WINDOW_MS;
  const recent = (userMessageTimestamps.get(userId) || []).filter((ts) => ts > windowStart);
  if (recent.length >= RATE_LIMIT_MAX) {
    userMessageTimestamps.set(userId, recent);
    return false;
  }
  recent.push(now);
  userMessageTimestamps.set(userId, recent);
  return true;
}

export function resetRateLimitsForTests(): void {
  userMessageTimestamps.clear();
}

export async function postChatMessage(params: {
  matchId: string;
  userId: string;
  userName: string;
  text: string;
}) {
  const { matchId, userId, userName, text } = params;
  const cleaned = text.trim();

  if (!cleaned) {
    throw new AppError(400, 'Message text cannot be empty');
  }
  if (cleaned.length > 500) {
    throw new AppError(400, 'Message text must be 500 characters or fewer');
  }

  const match = await prisma.match.findUnique({ where: { id: matchId }, select: { id: true } });
  if (!match) {
    throw new AppError(404, `Match '${matchId}' not found`);
  }

  if (!checkChatRateLimit(userId)) {
    throw new AppError(429, 'Rate limit exceeded: maximum 5 messages per 10 seconds.');
  }

  const moderation = await moderateChatMessage(cleaned);

  adminMetrics.recordModeration({
    matchId,
    userId,
    userName,
    textPreview: cleaned.slice(0, 80),
    status: moderation.allowed ? 'approved' : 'blocked',
    source: moderation.source,
    reason: moderation.reason,
  });

  if (!moderation.allowed) {
    await prisma.chatMessage.create({
      data: {
        matchId,
        userId,
        userName,
        text: cleaned,
        moderatedStatus: 'blocked',
        moderationSource: moderation.source,
        moderationReason: moderation.reason || 'Content violates community guidelines',
      },
    });

    throw new AppError(422, moderation.reason || 'Message blocked by moderation policy', {
      source: moderation.source,
    });
  }

  const message = await prisma.chatMessage.create({
    data: {
      matchId,
      userId,
      userName,
      text: cleaned,
      moderatedStatus: 'approved',
      moderationSource: moderation.source,
    },
  });

  const payload = {
    id: message.id,
    matchId: message.matchId,
    userId: message.userId,
    userName: message.userName,
    text: message.text,
    moderationSource: message.moderationSource,
    createdAt: message.createdAt.toISOString(),
  };

  await wsServer.broadcast(matchId, {
    type: 'chat',
    data: payload,
  });

  return payload;
}

export async function getRecentChatMessages(matchId: string, limit = 60) {
  const rows = await prisma.chatMessage.findMany({
    where: { matchId, moderatedStatus: 'approved' },
    orderBy: { createdAt: 'desc' },
    take: limit,
  });
  return rows.reverse().map((m) => ({
    id: m.id,
    matchId: m.matchId,
    userId: m.userId,
    userName: m.userName,
    text: m.text,
    moderationSource: m.moderationSource,
    createdAt: m.createdAt.toISOString(),
  }));
}
