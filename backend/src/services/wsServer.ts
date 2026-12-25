import { Server as HttpServer } from 'http';
import { URL } from 'url';
import { WebSocketServer, WebSocket } from 'ws';
import { prisma } from '../db/prisma';
import { logger } from '../config/logger';
import { pubSub } from './redisPubSub';

export interface WsBallEvent {
  type: 'ball';
  seq: number;
  sentAt: string;
  data: {
    id: string;
    matchId: string;
    innings: number;
    seq: number;
    over: number;
    ball: number;
    batter: string;
    bowler: string;
    runs: number;
    extras: number;
    extraType: string | null;
    totalRuns: number;
    wicket: boolean;
    wicketType: string | null;
    dismissedBatter: string | null;
    isLegal: boolean;
    commentary: string;
    commentarySource: string;
    timestamp: string;
  };
}

export interface WsGenericEvent {
  type: 'commentary_update' | 'chat' | 'prediction_scored' | 'match_reset' | 'pong' | 'replay_complete' | 'error';
  seq?: number;
  data?: unknown;
  message?: string;
}

type OutgoingEvent = WsBallEvent | WsGenericEvent;

interface ClientState {
  ws: WebSocket;
  matchId: string;
  isAlive: boolean;
  isReplaying: boolean;
  lastSentSeq: number;
  buffer: WsBallEvent[];
}

const MATCH_CHANNEL_PREFIX = 'krikbuzz:match:';

class MatchWebSocketServer {
  private wss: WebSocketServer | null = null;
  private clients = new Set<ClientState>();
  private rooms = new Map<string, Set<ClientState>>();
  private subscribedChannels = new Set<string>();
  private heartbeatTimer: NodeJS.Timeout | null = null;

  attach(server: HttpServer): void {
    this.wss = new WebSocketServer({
      server,
      path: '/ws',
      maxPayload: 64 * 1024,
    });

    this.wss.on('connection', (ws, req) => {
      void this.handleConnection(ws, req.url || '/ws');
    });

    this.heartbeatTimer = setInterval(() => {
      for (const client of this.clients) {
        if (!client.isAlive) {
          client.ws.terminate();
          this.removeClient(client);
          continue;
        }
        client.isAlive = false;
        if (client.ws.readyState === WebSocket.OPEN) {
          client.ws.ping();
        }
      }
    }, 30000);

    logger.info('WebSocket server attached at /ws');
  }

  private async ensureChannelSubscribed(matchId: string): Promise<void> {
    const channel = `${MATCH_CHANNEL_PREFIX}${matchId}`;
    if (this.subscribedChannels.has(channel)) return;
    this.subscribedChannels.add(channel);

    await pubSub.subscribe(channel, (_ch, raw) => {
      try {
        const event = JSON.parse(raw) as OutgoingEvent;
        this.fanOutLocal(matchId, event);
      } catch (err) {
        logger.error('Failed to parse PubSub WS event', { matchId, error: String(err) });
      }
    });
  }

  private async handleConnection(ws: WebSocket, rawUrl: string): Promise<void> {
    let matchId = '';
    let since = 0;

    try {
      const parsed = new URL(rawUrl, 'http://localhost');
      matchId = (parsed.searchParams.get('matchId') || '').trim();
      const sinceRaw = parsed.searchParams.get('since') ?? '0';
      const parsedSince = Number(sinceRaw);
      if (!matchId || !/^[a-zA-Z0-9_-]{1,64}$/.test(matchId)) {
        ws.send(JSON.stringify({ type: 'error', message: 'Invalid or missing matchId parameter' }));
        ws.close(1008, 'Invalid matchId');
        return;
      }
      if (!Number.isInteger(parsedSince) || parsedSince < 0) {
        ws.send(JSON.stringify({ type: 'error', message: 'Invalid since parameter (must be non-negative integer)' }));
        ws.close(1008, 'Invalid since');
        return;
      }
      since = parsedSince;
    } catch {
      ws.close(1008, 'Invalid URL');
      return;
    }

    const match = await prisma.match.findUnique({
      where: { id: matchId },
      select: { id: true, lastSeq: true },
    });

    if (!match) {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: 'error', message: `Match '${matchId}' not found` }));
      }
      ws.close(1008, 'Match not found');
      return;
    }

    const client: ClientState = {
      ws,
      matchId,
      isAlive: true,
      isReplaying: true,
      lastSentSeq: since,
      buffer: [],
    };

    // Join room BEFORE replay query so no live events are missed in the gap
    await this.ensureChannelSubscribed(matchId);
    this.clients.add(client);
    let room = this.rooms.get(matchId);
    if (!room) {
      room = new Set();
      this.rooms.set(matchId, room);
    }
    room.add(client);

    ws.on('pong', () => {
      client.isAlive = true;
    });

    ws.on('message', (data) => {
      try {
        const msg = JSON.parse(String(data)) as { type?: string };
        if (msg.type === 'ping' && ws.readyState === WebSocket.OPEN) {
          client.isAlive = true;
          ws.send(JSON.stringify({ type: 'pong' }));
        }
      } catch {
        // Ignore malformed client messages
      }
    });

    ws.on('close', () => {
      this.removeClient(client);
    });

    ws.on('error', () => {
      this.removeClient(client);
    });

    try {
      // Fetch all missed persisted deliveries strictly ascending
      const missedBalls = await prisma.ball.findMany({
        where: {
          matchId,
          seq: { gt: since },
        },
        orderBy: { seq: 'asc' },
      });

      const sentAt = new Date().toISOString();
      for (const b of missedBalls) {
        if (ws.readyState !== WebSocket.OPEN) break;
        if (b.seq <= client.lastSentSeq) continue;

        const evt: WsBallEvent = {
          type: 'ball',
          seq: b.seq,
          sentAt,
          data: {
            id: b.id,
            matchId: b.matchId,
            innings: b.inningsNumber,
            seq: b.seq,
            over: b.over,
            ball: b.ball,
            batter: b.batter,
            bowler: b.bowler,
            runs: b.runs,
            extras: b.extras,
            extraType: b.extraType,
            totalRuns: b.totalRuns,
            wicket: b.wicket,
            wicketType: b.wicketType,
            dismissedBatter: b.dismissedBatter,
            isLegal: b.isLegal,
            commentary: b.commentary,
            commentarySource: b.commentarySource,
            timestamp: b.timestamp.toISOString(),
          },
        };
        ws.send(JSON.stringify(evt));
        client.lastSentSeq = b.seq;
      }

      // Drain buffered live events strictly in order, deduplicating by seq
      const buffered = client.buffer.sort((a, b) => a.seq - b.seq);
      client.buffer = [];
      for (const evt of buffered) {
        if (ws.readyState !== WebSocket.OPEN) break;
        if (evt.seq <= client.lastSentSeq) continue;
        ws.send(JSON.stringify(evt));
        client.lastSentSeq = evt.seq;
      }

      client.isReplaying = false;

      if (ws.readyState === WebSocket.OPEN) {
        ws.send(
          JSON.stringify({
            type: 'replay_complete',
            seq: client.lastSentSeq,
            data: { matchId, replayedCount: missedBalls.length },
          })
        );
      }
    } catch (err) {
      logger.error('Error during WebSocket replay', { matchId, error: String(err) });
      this.removeClient(client);
      if (ws.readyState === WebSocket.OPEN) {
        ws.close(1011, 'Replay failed');
      }
    }
  }

  private removeClient(client: ClientState): void {
    this.clients.delete(client);
    const room = this.rooms.get(client.matchId);
    if (room) {
      room.delete(client);
      if (room.size === 0) {
        this.rooms.delete(client.matchId);
      }
    }
  }

  private fanOutLocal(matchId: string, event: OutgoingEvent): void {
    const room = this.rooms.get(matchId);
    if (!room || room.size === 0) return;

    const payload = JSON.stringify(event);

    for (const client of room) {
      if (client.ws.readyState !== WebSocket.OPEN) {
        this.removeClient(client);
        continue;
      }

      if (event.type === 'ball') {
        if (client.isReplaying) {
          client.buffer.push(event);
          continue;
        }
        if (event.seq <= client.lastSentSeq) {
          continue;
        }
        client.ws.send(payload);
        client.lastSentSeq = event.seq;
      } else {
        if (event.type === 'match_reset') {
          client.lastSentSeq = 0;
        }
        client.ws.send(payload);
      }
    }
  }

  async broadcast(matchId: string, event: OutgoingEvent): Promise<void> {
    await this.ensureChannelSubscribed(matchId);
    const channel = `${MATCH_CHANNEL_PREFIX}${matchId}`;
    await pubSub.publish(channel, event);
  }

  getStats() {
    const byMatch: Record<string, number> = {};
    for (const [matchId, room] of this.rooms.entries()) {
      byMatch[matchId] = room.size;
    }
    return {
      totalConnections: this.clients.size,
      byMatch,
      pubSubMode: pubSub.getMode(),
    };
  }

  async close(): Promise<void> {
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
    for (const client of this.clients) {
      try {
        client.ws.close(1001, 'Server shutting down');
      } catch {
        // Ignore
      }
    }
    this.clients.clear();
    this.rooms.clear();
    this.subscribedChannels.clear();
    if (this.wss) {
      await new Promise<void>((resolve) => this.wss!.close(() => resolve()));
      this.wss = null;
    }
  }
}

export const wsServer = new MatchWebSocketServer();
