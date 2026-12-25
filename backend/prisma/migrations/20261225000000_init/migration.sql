-- Krikbuzz Live Initial PostgreSQL Schema Migration
CREATE TABLE IF NOT EXISTS "User" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "email" TEXT NOT NULL UNIQUE,
  "passwordHash" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "role" TEXT NOT NULL DEFAULT 'fan',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL
);
CREATE INDEX IF NOT EXISTS "User_role_idx" ON "User"("role");

CREATE TABLE IF NOT EXISTS "Match" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "title" TEXT NOT NULL,
  "shortTitle" TEXT NOT NULL,
  "venue" TEXT NOT NULL,
  "format" TEXT NOT NULL DEFAULT 'T20',
  "status" TEXT NOT NULL DEFAULT 'LIVE',
  "teamA" TEXT NOT NULL,
  "teamACode" TEXT NOT NULL,
  "teamAColor" TEXT NOT NULL DEFAULT '#3B82F6',
  "teamB" TEXT NOT NULL,
  "teamBCode" TEXT NOT NULL,
  "teamBColor" TEXT NOT NULL DEFAULT '#F59E0B',
  "totalOvers" INTEGER NOT NULL DEFAULT 20,
  "currentInnings" INTEGER NOT NULL DEFAULT 1,
  "lastSeq" INTEGER NOT NULL DEFAULT 0,
  "isDemo" BOOLEAN NOT NULL DEFAULT false,
  "tossInfo" TEXT,
  "statusText" TEXT NOT NULL DEFAULT 'Live',
  "startTime" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL
);
CREATE INDEX IF NOT EXISTS "Match_status_idx" ON "Match"("status");

CREATE TABLE IF NOT EXISTS "Innings" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "matchId" TEXT NOT NULL REFERENCES "Match"("id") ON DELETE CASCADE,
  "number" INTEGER NOT NULL,
  "battingTeam" TEXT NOT NULL,
  "bowlingTeam" TEXT NOT NULL,
  "totalRuns" INTEGER NOT NULL DEFAULT 0,
  "wickets" INTEGER NOT NULL DEFAULT 0,
  "legalBalls" INTEGER NOT NULL DEFAULT 0,
  "extrasWides" INTEGER NOT NULL DEFAULT 0,
  "extrasNoBalls" INTEGER NOT NULL DEFAULT 0,
  "extrasByes" INTEGER NOT NULL DEFAULT 0,
  "extrasLegByes" INTEGER NOT NULL DEFAULT 0,
  "target" INTEGER,
  "status" TEXT NOT NULL DEFAULT 'IN_PROGRESS',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  UNIQUE("matchId", "number")
);
CREATE INDEX IF NOT EXISTS "Innings_matchId_idx" ON "Innings"("matchId");

CREATE TABLE IF NOT EXISTS "Ball" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "matchId" TEXT NOT NULL REFERENCES "Match"("id") ON DELETE CASCADE,
  "inningsNumber" INTEGER NOT NULL,
  "seq" INTEGER NOT NULL,
  "over" INTEGER NOT NULL,
  "ball" INTEGER NOT NULL,
  "batter" TEXT NOT NULL,
  "bowler" TEXT NOT NULL,
  "runs" INTEGER NOT NULL DEFAULT 0,
  "extras" INTEGER NOT NULL DEFAULT 0,
  "extraType" TEXT,
  "totalRuns" INTEGER NOT NULL DEFAULT 0,
  "wicket" BOOLEAN NOT NULL DEFAULT false,
  "wicketType" TEXT,
  "dismissedBatter" TEXT,
  "isLegal" BOOLEAN NOT NULL DEFAULT true,
  "commentary" TEXT NOT NULL,
  "commentarySource" TEXT NOT NULL DEFAULT 'pending',
  "timestamp" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE("matchId", "seq")
);
CREATE INDEX IF NOT EXISTS "Ball_matchId_inningsNumber_over_idx" ON "Ball"("matchId", "inningsNumber", "over");
CREATE INDEX IF NOT EXISTS "Ball_matchId_timestamp_idx" ON "Ball"("matchId", "timestamp");

CREATE TABLE IF NOT EXISTS "Prediction" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "userId" TEXT NOT NULL REFERENCES "User"("id") ON DELETE CASCADE,
  "matchId" TEXT NOT NULL REFERENCES "Match"("id") ON DELETE CASCADE,
  "innings" INTEGER NOT NULL,
  "over" INTEGER NOT NULL,
  "bucket" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE("userId", "matchId", "innings", "over")
);
CREATE INDEX IF NOT EXISTS "Prediction_matchId_innings_over_idx" ON "Prediction"("matchId", "innings", "over");
CREATE INDEX IF NOT EXISTS "Prediction_userId_idx" ON "Prediction"("userId");

CREATE TABLE IF NOT EXISTS "PredictionResult" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "predictionId" TEXT NOT NULL UNIQUE REFERENCES "Prediction"("id") ON DELETE CASCADE,
  "userId" TEXT NOT NULL REFERENCES "User"("id") ON DELETE CASCADE,
  "matchId" TEXT NOT NULL,
  "innings" INTEGER NOT NULL,
  "over" INTEGER NOT NULL,
  "predictedBucket" TEXT NOT NULL,
  "actualBucket" TEXT NOT NULL,
  "actualRuns" INTEGER NOT NULL,
  "points" INTEGER NOT NULL,
  "outcome" TEXT NOT NULL,
  "scoredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "PredictionResult_matchId_userId_idx" ON "PredictionResult"("matchId", "userId");
CREATE INDEX IF NOT EXISTS "PredictionResult_matchId_points_idx" ON "PredictionResult"("matchId", "points");

CREATE TABLE IF NOT EXISTS "ChatMessage" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "matchId" TEXT NOT NULL REFERENCES "Match"("id") ON DELETE CASCADE,
  "userId" TEXT NOT NULL REFERENCES "User"("id") ON DELETE CASCADE,
  "userName" TEXT NOT NULL,
  "text" TEXT NOT NULL,
  "moderatedStatus" TEXT NOT NULL DEFAULT 'approved',
  "moderationSource" TEXT NOT NULL DEFAULT 'deterministic',
  "moderationReason" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "ChatMessage_matchId_createdAt_idx" ON "ChatMessage"("matchId", "createdAt");
CREATE INDEX IF NOT EXISTS "ChatMessage_userId_createdAt_idx" ON "ChatMessage"("userId", "createdAt");

CREATE TABLE IF NOT EXISTS "Commentary" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "ballId" TEXT NOT NULL UNIQUE REFERENCES "Ball"("id") ON DELETE CASCADE,
  "matchId" TEXT NOT NULL REFERENCES "Match"("id") ON DELETE CASCADE,
  "seq" INTEGER NOT NULL,
  "text" TEXT NOT NULL,
  "source" TEXT NOT NULL DEFAULT 'pending',
  "model" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL
);
CREATE INDEX IF NOT EXISTS "Commentary_matchId_seq_idx" ON "Commentary"("matchId", "seq");
