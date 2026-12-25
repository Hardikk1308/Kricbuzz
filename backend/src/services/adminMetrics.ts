export interface ApiErrorEntry {
  id: string;
  timestamp: string;
  method: string;
  path: string;
  statusCode: number;
  message: string;
}

export interface ModerationEntry {
  id: string;
  timestamp: string;
  matchId: string;
  userId: string;
  userName: string;
  textPreview: string;
  status: 'approved' | 'blocked';
  source: 'deterministic' | 'ai' | 'fallback';
  reason?: string;
}

const MAX_ITEMS = 50;
const recentErrors: ApiErrorEntry[] = [];
const recentModerations: ModerationEntry[] = [];

const aiStats = {
  commentaryPending: 0,
  commentaryAi: 0,
  commentaryFallback: 0,
  askAiCount: 0,
  askFallbackCount: 0,
  lastCommentaryAt: null as string | null,
  lastError: null as string | null,
};

export const adminMetrics = {
  recordError(entry: Omit<ApiErrorEntry, 'id' | 'timestamp'>) {
    recentErrors.unshift({
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      timestamp: new Date().toISOString(),
      ...entry,
    });
    if (recentErrors.length > MAX_ITEMS) recentErrors.pop();
  },

  recordModeration(entry: Omit<ModerationEntry, 'id' | 'timestamp'>) {
    recentModerations.unshift({
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      timestamp: new Date().toISOString(),
      ...entry,
    });
    if (recentModerations.length > MAX_ITEMS) recentModerations.pop();
  },

  recordCommentaryPending() {
    aiStats.commentaryPending += 1;
  },

  recordCommentaryCompleted(source: 'ai' | 'fallback', error?: string) {
    aiStats.commentaryPending = Math.max(0, aiStats.commentaryPending - 1);
    if (source === 'ai') aiStats.commentaryAi += 1;
    else aiStats.commentaryFallback += 1;
    aiStats.lastCommentaryAt = new Date().toISOString();
    if (error) aiStats.lastError = error;
  },

  recordAsk(source: 'ai' | 'fallback') {
    if (source === 'ai') aiStats.askAiCount += 1;
    else aiStats.askFallbackCount += 1;
  },

  getSnapshot() {
    return {
      recentErrors: recentErrors.slice(0, 25),
      recentModerations: recentModerations.slice(0, 25),
      aiStats: { ...aiStats },
    };
  },
};
