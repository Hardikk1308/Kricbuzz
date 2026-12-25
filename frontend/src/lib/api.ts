import {
  AdminStatus,
  AuthUser,
  BallEvent,
  ChatMessageItem,
  LeaderboardEntry,
  MatchDetail,
  MatchSummary,
  PredictionBucket,
  PredictionItem,
} from './types';

export const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';
export const WS_BASE = process.env.NEXT_PUBLIC_WS_URL || 'ws://localhost:4000/ws';

export class ApiError extends Error {
  status: number;
  details?: unknown;
  constructor(status: number, message: string, details?: unknown) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

async function request<T>(
  path: string,
  options: RequestInit = {},
  token?: string | null
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) || {}),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
    cache: 'no-store',
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new ApiError(res.status, data?.error || `Request failed (${res.status})`, data?.details);
  }
  return data as T;
}

export const api = {
  health: () => request<{ status: string }>('/api/health'),

  signup: (payload: { email: string; password: string; name: string }) =>
    request<{ token: string; user: AuthUser }>('/api/auth/signup', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  login: (payload: { email: string; password: string }) =>
    request<{ token: string; user: AuthUser }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  me: (token: string) =>
    request<{
      user: AuthUser & { createdAt: string };
      stats: { totalPoints: number; correctPredictions: number; totalPredictions: number; accuracy: number };
    }>('/api/auth/me', {}, token),

  listMatches: () => request<{ matches: MatchSummary[] }>('/api/matches'),

  getMatch: (id: string) => request<MatchDetail>(`/api/matches/${id}`),

  getBalls: (id: string, since = 0) =>
    request<{ balls: BallEvent[] }>(`/api/matches/${id}/balls?since=${since}`),

  getLeaderboard: (id: string) =>
    request<{ matchId: string; leaderboard: LeaderboardEntry[] }>(`/api/matches/${id}/leaderboard`),

  getPredictions: (id: string, token: string) =>
    request<{ predictions: PredictionItem[] }>(`/api/matches/${id}/predictions`, {}, token),

  createPrediction: (
    id: string,
    payload: { innings: number; over: number; bucket: PredictionBucket },
    token: string
  ) =>
    request<{ prediction: PredictionItem }>(`/api/matches/${id}/predictions`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }, token),

  getChat: (id: string) => request<{ messages: ChatMessageItem[] }>(`/api/matches/${id}/chat`),

  postChat: (id: string, text: string, token: string) =>
    request<{ message: ChatMessageItem }>(`/api/matches/${id}/chat`, {
      method: 'POST',
      body: JSON.stringify({ text }),
    }, token),

  askMatch: (id: string, question: string) =>
    request<{ answer: string; source: 'ai' | 'fallback'; grounded: boolean; factsUsed: Record<string, unknown> }>(
      `/api/matches/${id}/ask`,
      {
        method: 'POST',
        body: JSON.stringify({ question }),
      }
    ),

  simulate: (id: string, payload: { action: 'start' | 'stop' | 'tick'; intervalMs?: number }, token: string) =>
    request<{ status: string; running?: boolean; ball?: BallEvent }>(`/api/matches/${id}/simulate`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }, token),

  getAdminStatus: (token: string) => request<AdminStatus>('/api/admin/status', {}, token),
};
