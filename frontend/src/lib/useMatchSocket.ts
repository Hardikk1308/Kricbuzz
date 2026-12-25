'use client';

import { useEffect, useRef, useState } from 'react';
import { WS_BASE } from './api';
import { BallEvent, ChatMessageItem } from './types';

export type SocketStatus = 'connecting' | 'live' | 'reconnecting' | 'offline';

interface UseMatchSocketOptions {
  matchId: string;
  initialSeq?: number;
  onBall?: (ball: BallEvent) => void;
  onCommentaryUpdate?: (seq: number, commentary: string, source: string) => void;
  onChat?: (msg: ChatMessageItem) => void;
  onPredictionScored?: () => void;
  onMatchReset?: () => void;
}

export function useMatchSocket({
  matchId,
  initialSeq = 0,
  onBall,
  onCommentaryUpdate,
  onChat,
  onPredictionScored,
  onMatchReset,
}: UseMatchSocketOptions) {
  const [status, setStatus] = useState<SocketStatus>('connecting');
  const lastSeqRef = useRef<number>(initialSeq);
  const retriesRef = useRef<number>(0);

  const callbacksRef = useRef({
    onBall,
    onCommentaryUpdate,
    onChat,
    onPredictionScored,
    onMatchReset,
  });
  callbacksRef.current = {
    onBall,
    onCommentaryUpdate,
    onChat,
    onPredictionScored,
    onMatchReset,
  };

  useEffect(() => {
    if (initialSeq > lastSeqRef.current) {
      lastSeqRef.current = initialSeq;
    }
  }, [initialSeq]);

  useEffect(() => {
    if (!matchId) return;

    let closedByUser = false;
    let ws: WebSocket | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;

    const connect = () => {
      if (closedByUser) return;
      setStatus(retriesRef.current > 0 ? 'reconnecting' : 'connecting');

      const url = `${WS_BASE}?matchId=${encodeURIComponent(matchId)}&since=${lastSeqRef.current}`;
      ws = new WebSocket(url);

      ws.onopen = () => {
        retriesRef.current = 0;
        setStatus('live');
      };

      ws.onmessage = (event) => {
        try {
          const payload = JSON.parse(event.data) as {
            type: string;
            seq?: number;
            data?: Record<string, unknown>;
          };

          if (payload.type === 'ball' && payload.data && typeof payload.seq === 'number') {
            if (payload.seq <= lastSeqRef.current) return; // Deduplicate strictly
            lastSeqRef.current = payload.seq;
            callbacksRef.current.onBall?.(payload.data as unknown as BallEvent);
          } else if (payload.type === 'commentary_update' && payload.data && typeof payload.seq === 'number') {
            callbacksRef.current.onCommentaryUpdate?.(
              payload.seq,
              String(payload.data.commentary || ''),
              String(payload.data.commentarySource || 'fallback')
            );
          } else if (payload.type === 'chat' && payload.data) {
            callbacksRef.current.onChat?.(payload.data as unknown as ChatMessageItem);
          } else if (payload.type === 'prediction_scored') {
            callbacksRef.current.onPredictionScored?.();
          } else if (payload.type === 'match_reset') {
            lastSeqRef.current = 0;
            callbacksRef.current.onMatchReset?.();
          }
        } catch {
          // Ignore malformed WS frame
        }
      };

      ws.onclose = () => {
        if (closedByUser) return;
        setStatus('reconnecting');
        const delay = Math.min(8000, 800 * Math.pow(1.6, retriesRef.current));
        retriesRef.current += 1;
        reconnectTimer = setTimeout(connect, delay);
      };

      ws.onerror = () => {
        ws?.close();
      };
    };

    connect();

    return () => {
      closedByUser = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      ws?.close();
    };
  }, [matchId]);

  return { status, lastSeqRef };
}
