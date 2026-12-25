# Krikbuzz Live

A full-stack, real-time cricket match centre featuring an always-live simulated match (`demo`), ball-by-ball WebSocket streaming with gap-free sequence replay, over predictions & podium leaderboard, moderated live fan chat, grounded AI match Q&A, async AI commentary, and an admin operations dashboard.

---

## Architecture Overview

```
                    ┌─────────────────────────────────────────┐
                    │         Next.js 15 App Router           │
                    │  Tailwind · Framer Motion · Recharts    │
                    └───────────────┬─────────────────────────┘
                                    │ REST + WS (/ws?matchId=demo&since=<seq>)
                    ┌───────────────▼─────────────────────────┐
                    │      Node.js + Express + ws Server      │
                    │  JWT Auth · Zod · Rate Limit · Logger   │
                    └──┬────────────┬──────────────────┬──────┘
                       │            │                  │
        ┌──────────────▼─┐   ┌──────▼───────┐   ┌─────▼────────────┐
        │ Prisma ORM     │   │ Redis Pub/Sub│   │ Google Gemini AI │
        │ PostgreSQL 16  │   │ (or single-  │   │ (async commentary│
        │ (SQLite local  │   │ instance     │   │  moderation &    │
        │ fallback)      │   │ fallback)    │   │  grounded Q&A)   │
        └────────────────┘   └──────────────┘   └──────────────────┘
```

### Critical WebSocket Replay & Gap-Free Transition
1. Client connects to `ws://localhost:4000/ws?matchId=demo&since=<last_seq>`.
2. Server validates `matchId` and `since`, joins the client to the match room **in replay mode** (`isReplaying = true`), and buffers any incoming live ball events.
3. Server queries persisted balls with `seq > since` in strictly ascending order and transmits them.
4. Server drains any buffered live events whose `seq > lastSentSeq` in strictly ascending order.
5. Client transitions to direct live fan-out (`isReplaying = false`) with per-client `lastSentSeq` deduplication and heartbeat ping/pong.
6. A `replay_complete` frame signals completion of historical catch-up.

---

## Tech Stack

- **Frontend:** Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS, Framer Motion, Lucide React, Recharts
- **Backend:** Node.js, Express, TypeScript, `ws` native WebSockets, Zod validation, JWT + bcryptjs
- **Database:** Prisma ORM with canonical **PostgreSQL** schema & migration (`backend/prisma/schema.prisma`, `backend/prisma/migrations/20261225000000_init/migration.sql`) and a zero-Docker **SQLite** mirror schema (`backend/prisma/schema.sqlite.prisma`) for machines without Docker/PostgreSQL installed
- **Realtime:** Native WebSocket (`/ws`) + Redis Pub/Sub (`ioredis`) with documented single-instance in-memory fallback
- **AI:** Google Gemini (`@google/genai`) with clearly labelled deterministic fallbacks when `GEMINI_API_KEY` is unset
- **Testing:** Vitest + Supertest + 50-client concurrent WebSocket load tester

---

## Quick Start

### 1. Environment Configuration
Copy `.env.example` to `backend/.env` (and optionally `frontend/.env.local`).

### 2. Option A: Docker Compose (PostgreSQL + Redis — Production/Recommended)
```bash
docker compose up -d
cd backend
npm install
npm run db:generate
npm run db:migrate
npm run db:seed
```

### 2. Option B: Zero-Docker Local Dev (SQLite + In-Memory Pub/Sub)
If Docker/PostgreSQL/Redis are not installed on your machine, use the mirror SQLite Prisma schema:
```bash
cd backend
# Set DATABASE_URL="file:./dev.db" and DATABASE_PROVIDER="sqlite" in backend/.env
npm install
npm run db:generate:local
npm run db:push:local
npm run db:seed
```

### 3. Start Backend & Frontend
```bash
# Terminal 1 — Backend (http://localhost:4000, WS ws://localhost:4000/ws)
cd backend
npm run dev

# Terminal 2 — Frontend (http://localhost:3000)
cd frontend
npm install
npm run dev
```

On startup, the backend automatically starts the continuous `demo` match simulator (`SIMULATOR_AUTO_START=true`, default interval `2500ms`).

---

## Development Admin Credentials (Configurable via Env)

These are **development-only** defaults configured via environment variables in `backend/.env` (`ADMIN_EMAIL`, `ADMIN_PASSWORD`). Never use them in production.

- **Email:** `admin@krikbuzz.live` (from `ADMIN_EMAIL`)
- **Password:** `ChangeMeAdmin123!` (from `ADMIN_PASSWORD`)

Seeded demo fan accounts (`FanPassword123!`): `arjun@krikbuzz.live`, `priya@krikbuzz.live`, `rohan@krikbuzz.live`, `ananya@krikbuzz.live`, `vikram@krikbuzz.live`.

---

## API Contract Reference

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| `GET` | `/api/health` | Public | Returns `{ "status": "ok" }` |
| `POST` | `/api/auth/signup` | Public | Create fan account (ignores any supplied `role`) |
| `POST` | `/api/auth/login` | Public | Authenticate and receive `{ token, user }` |
| `GET` | `/api/auth/me` | Bearer | Current user profile and prediction stats |
| `GET` | `/api/matches` | Public | List matches with active score summaries |
| `GET` | `/api/matches/:id` | Public | Full match detail with derived scorecard & recent balls |
| `GET` | `/api/matches/:id/balls?since=<seq>` | Public | Replay balls with `seq > since` ascending |
| `GET` | `/api/matches/:id/leaderboard` | Public | Ranked prediction leaderboard |
| `GET` | `/api/matches/:id/predictions` | Bearer | Authenticated user's predictions |
| `POST` | `/api/matches/:id/predictions` | Bearer | Submit `{ innings, over, bucket }` (`0-5`, `6-10`, `11+`) |
| `GET` | `/api/matches/:id/chat` | Public | Recent approved fan chat messages |
| `POST` | `/api/matches/:id/chat` | Bearer | Send `{ text }` (5 msgs/10s limit, HTTP 422 if abusive) |
| `POST` | `/api/matches/:id/ask` | Public | Grounded Q&A `{ question }` -> `{ answer, source, grounded }` |
| `POST` | `/api/matches/:id/simulate` | Admin | `{ action: "start" | "stop" | "tick", intervalMs? }` |
| `GET` | `/api/admin/status` | Admin | WS client counts, simulator state, moderation log, errors, AI stats |

---

## Testing & Load Testing

```bash
# Unit & Integration Tests (Vitest + Supertest)
cd backend
npm test

# 50-Client Concurrent WebSocket Load Test (run while backend is live)
npm run test:load

# Typecheck & Production Builds
npm run typecheck
npm run build
cd ../frontend
npm run typecheck
npm run build
```

---

## Scaling Analysis: 100,000 Concurrent Fans

This implementation is architected for horizontal scaling:
- **Stateless API servers** behind a load balancer using Redis Pub/Sub for cross-instance fan-out.
- **Zero per-fan DB queries on each delivery:** one transaction persists the ball, then a single Redis publish fans out to all subscribed WebSocket workers.
- **Short-TTL caching** on `GET /api/matches/:id` and indexed queries on `(matchId, seq)`.
- **Async AI commentary** runs out-of-band so LLM latency never blocks delivery fan-out.

**First bottleneck at 100,000 concurrent fans:**
1. **Single-node WebSocket fan-out & file descriptors/CPU:** A single Node.js process serializing JSON and calling `ws.send` across 100k sockets saturates the event loop. *Mitigation:* shard WebSocket gateways horizontally (e.g., 10–20 pods at 5k–10k sockets each), serialize the payload once per pod (pre-encoded `Buffer`), and consider a dedicated push layer (uWebSockets.js / Go / Envoy).
2. **PostgreSQL read burst on reconnect storms:** If tens of thousands of fans reconnect simultaneously with `since=<old_seq>`, DB replay queries will spike CPU/IO. *Mitigation:* serve recent balls from a Redis Stream / Ring Buffer cache (`ZRANGEBYSCORE`), add read replicas, and apply jittered exponential backoff on clients.

*Note: Local testing verifies 50 concurrent WebSocket clients, not 100,000.*

---

## Known Limitations
- **Local environment database:** Docker, PostgreSQL, and Redis binaries are not installed on this local machine, so local execution and automated test verification use the Prisma SQLite mirror schema (`schema.sqlite.prisma`) and in-memory Pub/Sub mode. The canonical PostgreSQL schema, SQL migration, Redis Pub/Sub client, and `docker-compose.yml` are fully implemented and deployed on Render with PostgreSQL.
- **Gemini AI:** Uses `gemini-3.5-flash-lite` by default (`GEMINI_MODEL`) with `5000ms` pacing on routine balls and `45s` cooldown on `429 RESOURCE_EXHAUSTED` to stay within free-tier rate limits while prioritizing wickets, `4`s, `6`s, **Ask the Match**, and chat moderation. When `GEMINI_API_KEY` is unset, it transparently uses clearly labelled deterministic fallbacks.

---

## Feature Status

| Requirement | Status | Notes |
|-------------|--------|-------|
| M1 — Auth & RBAC (`signup`, `login`, `me`, admin guard) | Complete | JWT + bcryptjs; client-supplied `role` ignored on signup |
| M2 — Live Match Engine & continuous `demo` simulator | Complete | Pure scoring engine + derived scorecard; auto-starts at `2500ms` |
| M3 — WebSocket `/ws?matchId=demo&since=<seq>` & replay | Complete | Buffer + replay + dedup verified with 50-client load test |
| M4 — Predictions & podium leaderboard | Complete | Lock-on-first-ball, DB unique constraint, 10/3/0 scoring |
| M5 — Fan Chat, rate limit (5/10s) & moderation | Complete | HTTP `429` rate limit, HTTP `422` deterministic + Gemini moderation |
| M6 — Async AI commentary & grounded Ask the Match | Complete | Non-blocking Gemini `gemini-3.5-flash-lite` + deterministic fallback |
| Admin Dashboard (`/admin`) | Complete | Live WS counts, simulator start/stop/tick, moderation & error logs |
| Responsive UI + Recharts + PWA manifest | Complete | Deployed on Netlify (`krickbuzz.netlify.app`) |
| Redis Pub/Sub multi-instance scaling | Ready | Implemented with `ioredis`; runs single-instance `memory` mode without `REDIS_URL` |

---

## Documentation

- Architecture diagram, data model, and trade-offs: [ARCHITECTURE.md](ARCHITECTURE.md)
- Environment template: [.env.example](.env.example)

---

## AI Usage Log

This project uses AI in two places:
1. **Runtime AI features (Google Gemini `gemini-3.5-flash-lite`):**
   - **Ball-by-ball commentary:** Async, non-blocking, strictly constrained to delivery JSON (no invented stats/shots). Paced at `5000ms` (prioritizing `4`, `6`, `wicket`) with `45s` `429` cooldown and deterministic fallback.
   - **Chat moderation:** Fast deterministic profanity/spam filter runs first, followed by optional Gemini contextual moderation.
   - **Ask the Match:** Backend retrieves and computes verified DB facts first; Gemini only phrases a concise response from those facts (returns honest unavailable message if data is missing).
2. **Development assistance:**
   - AI coding assistance was used to scaffold full-stack TypeScript modules, Prisma schemas/migrations, UI components, automated Vitest/Supertest tests, and deployment debugging (Next.js CVE-2025-55182 upgrade, Gemini model migration & rate-limit pacing, Render/Netlify deployment & CORS normalization). All builds, tests, and the 50-client WebSocket load test were executed and verified in this environment.
