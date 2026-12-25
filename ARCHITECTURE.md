# Krikbuzz Live — Architecture

## 1. System Architecture Diagram

```mermaid
flowchart TB
    subgraph Client["Client (Browser / Mobile)"]
        UI["Next.js 15 App Router\nReact 19 · Tailwind · Framer Motion · Recharts"]
        WSClient["useMatchSocket Hook\n(auto-reconnect + since=lastSeq + dedup)"]
        UI --> WSClient
    end

    subgraph Edge["Netlify (Frontend Hosting)"]
        UI
    end

    subgraph Backend["Render (Node.js + Express + ws)"]
        API["REST API Layer\nExpress · Zod · JWT · Helmet · CORS"]
        WS["WebSocket Gateway (/ws)\nReplay Buffer + Heartbeat Ping/Pong"]
        Sim["Continuous Match Simulator\n(2500ms tick, always-live demo)"]
        Engine["Pure Cricket Scoring Engine\n(legal/illegal balls, overs, RR, scorecard)"]
        Pred["Prediction & Leaderboard Service\n(lock on first ball, transactional scoring)"]
        Chat["Chat Service\n(5 msgs/10s rate limit + moderation)"]
        AI["AI Service\n(Google Gemini 3.5 Flash-Lite\n+ deterministic fallbacks)"]
        PubSub["Pub/Sub Abstraction\n(Redis ioredis / In-Memory fallback)"]

        API --> Engine
        API --> Pred
        API --> Chat
        API --> AI
        Sim --> Engine
        Sim --> PubSub
        Pred --> PubSub
        Chat --> PubSub
        AI --> PubSub
        PubSub --> WS
    end

    subgraph Data["Persistence & External Services"]
        PG["PostgreSQL 16 (Prisma ORM)\nSQLite mirror for zero-Docker local dev"]
        Redis["Redis 7 Pub/Sub\n(optional in single-instance dev)"]
        Gemini["Google Gemini API\n(gemini-3.5-flash-lite)"]
    end

    UI -- "HTTPS REST" --> API
    WSClient -- "WSS /ws?matchId=demo&since=seq" --> WS
    API --> PG
    Sim --> PG
    Pred --> PG
    Chat --> PG
    AI --> PG
    PubSub -. "multi-instance" .-> Redis
    AI -- "async / paced" .-> Gemini
```

### WebSocket Gap-Free Replay Sequence

```mermaid
sequenceDiagram
    participant C as Client
    participant W as WS Server (/ws)
    participant DB as PostgreSQL
    participant P as Pub/Sub

    C->>W: Connect ?matchId=demo&since=10
    W->>W: Validate matchId & since
    W->>W: Join room (isReplaying = true)
    W->>DB: SELECT balls WHERE seq > 10 ORDER BY seq ASC
    par Live tick during replay
        P-->>W: Live ball seq=13
        W->>W: Buffer seq=13 (client isReplaying)
    end
    DB-->>W: Return balls seq=11, 12
    W->>C: Send ball seq=11, 12
    W->>C: Drain buffer -> send ball seq=13
    W->>W: Set isReplaying = false, lastSentSeq = 13
    W->>C: Send replay_complete
    P-->>W: Live ball seq=14
    W->>C: Send ball seq=14 (deduped by seq)
```

---

## 2. Data Model (Prisma)

Canonical schema: [`backend/prisma/schema.prisma`](backend/prisma/schema.prisma) (PostgreSQL) with an identical zero-Docker mirror at [`backend/prisma/schema.sqlite.prisma`](backend/prisma/schema.sqlite.prisma).

| Model | Purpose | Key Constraints & Indexes |
|-------|---------|---------------------------|
| `User` | Fans and admins | `email @unique`, `role` (`"fan"` / `"admin"`), `@@index([role])` |
| `Match` | Match metadata & live pointer (`id = "demo"`) | `lastSeq`, `currentInnings`, `status`, `@@index([status])` |
| `Innings` | Per-innings aggregates & target | `@@unique([matchId, number])`, `@@index([matchId])` |
| `Ball` | Immutable ball-by-ball event log | `@@unique([matchId, seq])`, `@@index([matchId, inningsNumber, over])`, `@@index([matchId, timestamp])` |
| `Prediction` | Fan over-total bucket prediction (`0-5`, `6-10`, `11+`) | `@@unique([userId, matchId, innings, over])`, `@@index([matchId, innings, over])` |
| `PredictionResult` | Scored prediction outcome (`exact` 10 / `adjacent` 3 / `miss` 0) | `predictionId @unique`, `@@index([matchId, userId])`, `@@index([matchId, points])` |
| `ChatMessage` | Fan chat + moderation audit status | `@@index([matchId, createdAt])`, `@@index([userId, createdAt])` |
| `Commentary` | Async commentary status (`pending` / `ai` / `fallback`) | `ballId @unique`, `@@index([matchId, seq])` |

### Key Design Rules
- **Single source of truth:** Scorecards, batter/bowler stats, run rates, and over summaries are derived from stored `Ball` events via `deriveInningsState()` — never manually maintained on the frontend.
- **Transactional consistency:** Ball persistence + `lastSeq` increment + innings aggregate updates run inside `prisma.$transaction`. Prediction creation enforces lock-on-first-ball and duplicate prevention inside a transaction with DB-level unique constraints.

---

## 3. API Contract

| Method | Endpoint | Auth | Notes |
|--------|----------|------|-------|
| `GET` | `/api/health` | Public | `{ "status": "ok" }` |
| `POST` | `/api/auth/signup` | Public | Forces `role: "fan"` server-side |
| `POST` | `/api/auth/login` | Public | Returns `{ token, user }` |
| `GET` | `/api/auth/me` | Bearer | Current user & prediction stats |
| `GET` | `/api/matches` | Public | Match list with active scores |
| `GET` | `/api/matches/:id` | Public | Full match detail & derived scorecard |
| `GET` | `/api/matches/:id/balls?since=<seq>` | Public | Replay balls `seq > since` ascending |
| `GET` | `/api/matches/:id/leaderboard` | Public | Ranked leaderboard |
| `GET` | `/api/matches/:id/predictions` | Bearer | Authenticated user's predictions |
| `POST` | `/api/matches/:id/predictions` | Bearer | Submit `{ innings, over, bucket }` |
| `GET` | `/api/matches/:id/chat` | Public | Recent approved fan messages |
| `POST` | `/api/matches/:id/chat` | Bearer | Rate-limited (5/10s), HTTP `422` if abusive |
| `POST` | `/api/matches/:id/ask` | Public | Grounded DB-fact Q&A |
| `POST` | `/api/matches/:id/simulate` | Admin | `{ action: "start" | "stop" | "tick" }` |
| `GET` | `/api/admin/status` | Admin | Live telemetry, WS counts, errors, AI stats |

---

## 4. Key Trade-Offs & Decisions

| Decision | Chosen Approach | Trade-Off / Why |
|----------|-----------------|-----------------|
| **Frontend & Backend hosting** | Split: Netlify (Next.js) + Render (Express/WS + PostgreSQL) | Netlify serverless cannot keep a long-lived `/ws` server or continuous `2.5s` simulator alive. |
| **Database locally vs prod** | Canonical PostgreSQL schema + SQLite mirror schema | Enables zero-Docker local dev/tests on machines without Postgres while keeping production strictly PostgreSQL. Uses `String` instead of native Prisma `enum` for cross-provider parity; validated via Zod. |
| **Pub/Sub** | Redis Pub/Sub (`ioredis`) with in-memory fallback | Zero friction in single-instance dev/free-tier hosting while ready for horizontal multi-instance scaling when `REDIS_URL` is provided. |
| **AI Commentary & Rate Limits** | Async non-blocking Gemini (`gemini-3.5-flash-lite`) with `5000ms` pacing + `45s` `429` cooldown + deterministic template fallback | Never delays WebSocket ball delivery and stays within free-tier 15 req/min quota, reserving headroom for **Ask the Match** and chat moderation. |
| **Ask the Match Grounding** | Backend computes verified DB facts first, passes only facts to Gemini | Prevents LLM hallucinations; returns `"I don't have enough match data to answer that accurately."` when facts are unavailable. |
| **Chat Rate Limiting** | In-memory sliding window (5 msgs / 10s per user) | Fast and zero extra latency in single-instance deployments. At multi-instance scale, move the counter to Redis (`INCR` + `EXPIRE` or sorted set). |
| **Scaling to 100,000 concurrent fans** | Stateless API pods + Redis Pub/Sub + short-TTL match read cache | First bottleneck at 100k is single-node WS fan-out CPU/file descriptors and reconnect-storm DB replay queries. Mitigation: horizontal WS gateway pods (5k–10k sockets each), pre-serialized payload buffers, and a Redis ring buffer for recent ball replays. |
