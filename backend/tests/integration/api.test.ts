import http from 'http';
import request from 'supertest';
import WebSocket from 'ws';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { createApp } from '../../src/app';
import { prisma } from '../../src/db/prisma';
import { wsServer } from '../../src/services/wsServer';
import { pubSub } from '../../src/services/redisPubSub';
import { resetRateLimitsForTests } from '../../src/services/chatService';

const app = createApp();
let server: http.Server;
let port = 0;
let fanToken = '';
let adminToken = '';
const testFanEmail = `testfan-${Date.now()}@krikbuzz.live`;

beforeAll(async () => {
  await prisma.$connect();
  await pubSub.init();
  server = http.createServer(app);
  wsServer.attach(server);
  await new Promise<void>((resolve) => {
    server.listen(0, () => {
      const addr = server.address();
      port = typeof addr === 'object' && addr ? addr.port : 0;
      resolve();
    });
  });
});

afterAll(async () => {
  await wsServer.close();
  await pubSub.close();
  await new Promise<void>((resolve) => server.close(() => resolve()));
  await prisma.user.deleteMany({ where: { email: testFanEmail } });
  await prisma.$disconnect();
});

describe('Krikbuzz Live API & WebSocket Integration', () => {
  it('GET /api/health returns status ok', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok' });
  });

  it('POST /api/auth/signup creates fan account and ignores client-supplied role', async () => {
    const res = await request(app)
      .post('/api/auth/signup')
      .send({
        email: testFanEmail,
        password: 'password123',
        name: 'Test Fan',
        role: 'admin', // Must be ignored!
      });
    expect(res.status).toBe(201);
    expect(res.body.token).toBeTruthy();
    expect(res.body.user.role).toBe('fan');
    fanToken = res.body.token;
  });

  it('POST /api/auth/login authenticates fan and admin accounts', async () => {
    const fanRes = await request(app)
      .post('/api/auth/login')
      .send({ email: testFanEmail, password: 'password123' });
    expect(fanRes.status).toBe(200);
    expect(fanRes.body.user.role).toBe('fan');

    const adminEmail = process.env.ADMIN_EMAIL || 'admin@krikbuzz.live';
    const adminPassword = process.env.ADMIN_PASSWORD || 'ChangeMeAdmin123!';
    const adminRes = await request(app)
      .post('/api/auth/login')
      .send({ email: adminEmail, password: adminPassword });
    expect(adminRes.status).toBe(200);
    expect(adminRes.body.user.role).toBe('admin');
    adminToken = adminRes.body.token;
  });

  it('enforces authentication and admin-only role on /simulate', async () => {
    const unauth = await request(app).post('/api/matches/demo/simulate').send({ action: 'tick' });
    expect(unauth.status).toBe(401);

    const asFan = await request(app)
      .post('/api/matches/demo/simulate')
      .set('Authorization', `Bearer ${fanToken}`)
      .send({ action: 'tick' });
    expect(asFan.status).toBe(403);
  });

  it('GET /api/matches/demo/balls replays deliveries strictly ascending', async () => {
    const res = await request(app).get('/api/matches/demo/balls?since=0');
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.balls)).toBe(true);
    expect(res.body.balls.length).toBeGreaterThan(0);

    for (let i = 1; i < res.body.balls.length; i++) {
      expect(res.body.balls[i].seq).toBeGreaterThan(res.body.balls[i - 1].seq);
    }
  });

  it('locks predictions for started overs and prevents duplicate predictions', async () => {
    // Over 1 already started in seeded demo match -> must be locked (409)
    const lockedRes = await request(app)
      .post('/api/matches/demo/predictions')
      .set('Authorization', `Bearer ${fanToken}`)
      .send({ innings: 1, over: 1, bucket: '6-10' });
    expect(lockedRes.status).toBe(409);

    // Future over 19 should succeed once, then fail as duplicate (409)
    const futureRes = await request(app)
      .post('/api/matches/demo/predictions')
      .set('Authorization', `Bearer ${fanToken}`)
      .send({ innings: 1, over: 19, bucket: '6-10' });
    expect(futureRes.status).toBe(201);

    const dupRes = await request(app)
      .post('/api/matches/demo/predictions')
      .set('Authorization', `Bearer ${fanToken}`)
      .send({ innings: 1, over: 19, bucket: '11+' });
    expect(dupRes.status).toBe(409);
  });

  it('enforces chat moderation (422) and rate limit (429)', async () => {
    resetRateLimitsForTests();

    const blocked = await request(app)
      .post('/api/matches/demo/chat')
      .set('Authorization', `Bearer ${fanToken}`)
      .send({ text: 'You are an idiot loser' });
    expect(blocked.status).toBe(422);

    // 4 more messages within 10s (total 5 including blocked) should pass, 6th should 429
    for (let i = 0; i < 4; i++) {
      const ok = await request(app)
        .post('/api/matches/demo/chat')
        .set('Authorization', `Bearer ${fanToken}`)
        .send({ text: `Great shot number ${i + 1}!` });
      expect(ok.status).toBe(201);
    }

    const rateLimited = await request(app)
      .post('/api/matches/demo/chat')
      .set('Authorization', `Bearer ${fanToken}`)
      .send({ text: 'One too many messages!' });
    expect(rateLimited.status).toBe(429);
  });

  it('grounds Ask the Match answers and avoids hallucination', async () => {
    const scoreRes = await request(app)
      .post('/api/matches/demo/ask')
      .send({ question: 'Who is the top scorer?' });
    expect(scoreRes.status).toBe(200);
    expect(scoreRes.body.grounded).toBe(true);
    expect(typeof scoreRes.body.answer).toBe('string');

    const unknownRes = await request(app)
      .post('/api/matches/demo/ask')
      .send({ question: 'Who won the FIFA World Cup in 1998?' });
    expect(unknownRes.status).toBe(200);
    expect(unknownRes.body.grounded).toBe(false);
    expect(unknownRes.body.answer).toBe("I don't have enough match data to answer that accurately.");
  });

  it('replays missed balls on WebSocket reconnect and delivers live ticks in order', async () => {
    const preMatch = await request(app).get('/api/matches/demo');
    const lastSeq = preMatch.body.lastSeq as number;
    const since = Math.max(0, lastSeq - 3);

    const received: number[] = [];

    const ws = new WebSocket(`ws://localhost:${port}/ws?matchId=demo&since=${since}`);

    await new Promise<void>((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error('WS timeout')), 5000);
      ws.on('message', (raw) => {
        const msg = JSON.parse(String(raw)) as { type: string; seq?: number };
        if (msg.type === 'ball' && typeof msg.seq === 'number') {
          received.push(msg.seq);
        }
        if (msg.type === 'replay_complete') {
          clearTimeout(timeout);
          resolve();
        }
      });
      ws.on('error', reject);
    });

    expect(received.length).toBeGreaterThanOrEqual(3);
    for (let i = 1; i < received.length; i++) {
      expect(received[i]).toBeGreaterThan(received[i - 1]);
    }

    // Now trigger a live tick as admin and verify WS receives it within 1s
    const startWait = Date.now();
    const liveSeqPromise = new Promise<number>((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error('Live ball timeout')), 2000);
      const handler = (raw: WebSocket.RawData) => {
        const msg = JSON.parse(String(raw)) as { type: string; seq?: number };
        if (msg.type === 'ball' && typeof msg.seq === 'number' && msg.seq > lastSeq) {
          clearTimeout(timeout);
          ws.off('message', handler);
          resolve(msg.seq);
        }
      };
      ws.on('message', handler);
    });

    const simRes = await request(app)
      .post('/api/matches/demo/simulate')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ action: 'tick' });
    expect(simRes.status).toBe(201);

    const liveSeq = await liveSeqPromise;
    expect(liveSeq).toBe(lastSeq + 1);
    expect(Date.now() - startWait).toBeLessThan(1000);

    ws.close();
  });

  it('returns ranked leaderboard entries', async () => {
    const res = await request(app).get('/api/matches/demo/leaderboard');
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.leaderboard)).toBe(true);
    expect(res.body.leaderboard.length).toBeGreaterThan(0);
    expect(res.body.leaderboard[0].rank).toBe(1);
  });
});
