'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Send, ShieldAlert, Users } from 'lucide-react';
import { api, ApiError } from '@/lib/api';
import { ChatMessageItem } from '@/lib/types';
import { useAuth, useToast } from './Providers';

interface Props {
  matchId: string;
  messages: ChatMessageItem[];
}

export function FanChat({ matchId, messages }: Props) {
  const { user, token } = useAuth();
  const { pushToast } = useToast();
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [moderationMsg, setModerationMsg] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !text.trim()) return;
    setSending(true);
    setModerationMsg(null);
    try {
      await api.postChat(matchId, text.trim(), token);
      setText('');
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 422 || err.status === 429) {
          setModerationMsg(err.message);
        }
        pushToast(err.message, 'error');
      } else {
        pushToast('Failed to send message', 'error');
      }
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="glass-card rounded-2xl flex flex-col h-[520px] overflow-hidden">
      <div className="px-5 py-3.5 bg-surface/90 border-b border-slate-800 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Users className="h-4 w-4 text-accent" />
          <h3 className="font-display font-bold text-sm text-white">Live Fan Zone</h3>
        </div>
        <span className="inline-flex items-center gap-1.5 text-xs text-accent">
          <span className="h-2 w-2 rounded-full bg-accent live-dot" />
          Moderated · Live
        </span>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-3">
        {messages.length === 0 ? (
          <div className="h-full flex items-center justify-center text-sm text-slate-400">
            Start the conversation! Cheer on your team.
          </div>
        ) : (
          messages.map((m) => {
            const isMine = user?.id === m.userId;
            return (
              <div
                key={m.id}
                className={`flex items-start gap-2.5 ${isMine ? 'flex-row-reverse' : ''}`}
              >
                <div className="h-8 w-8 rounded-full bg-slate-800 border border-slate-700 text-xs font-bold text-accent flex items-center justify-center shrink-0">
                  {m.userName.slice(0, 1).toUpperCase()}
                </div>
                <div
                  className={`max-w-[78%] rounded-2xl px-3.5 py-2.5 text-sm ${
                    isMine
                      ? 'bg-accent/15 border border-accent/30 text-white'
                      : 'bg-surface border border-slate-800 text-slate-100'
                  }`}
                >
                  <div className={`flex items-center gap-2 mb-0.5 text-[11px] ${isMine ? 'justify-end' : ''}`}>
                    <span className="font-semibold text-slate-300">{m.userName}</span>
                    <span className="text-slate-500">
                      {new Date(m.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </div>
                  <p className="leading-relaxed break-words">{m.text}</p>
                </div>
              </div>
            );
          })
        )}
        <div ref={bottomRef} />
      </div>

      {moderationMsg && (
        <div className="mx-4 mb-2 px-3 py-2 rounded-xl bg-danger/15 border border-danger/40 text-danger text-xs flex items-center gap-2">
          <ShieldAlert className="h-4 w-4 shrink-0" />
          {moderationMsg}
        </div>
      )}

      <div className="p-3.5 bg-surface/90 border-t border-slate-800">
        {user ? (
          <form onSubmit={handleSend} className="flex items-center gap-2">
            <input
              type="text"
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Say something about the match..."
              maxLength={500}
              className="flex-1 bg-canvas border border-slate-700 focus:border-accent/60 rounded-xl px-4 py-2.5 text-sm text-white placeholder:text-slate-500 outline-none transition"
            />
            <button
              type="submit"
              disabled={sending || !text.trim()}
              className="px-4 py-2.5 rounded-xl bg-accent text-canvas font-semibold text-sm hover:bg-lime-300 transition disabled:opacity-50 inline-flex items-center gap-1.5"
              aria-label="Send chat message"
            >
              <Send className="h-4 w-4" />
              <span className="hidden sm:inline">Send</span>
            </button>
          </form>
        ) : (
          <div className="flex items-center justify-between gap-3 text-sm text-slate-300">
            <span>Sign in to chat with other fans (max 5 msgs / 10s).</span>
            <Link href="/login" className="px-3.5 py-1.5 rounded-lg bg-accent text-canvas font-semibold text-xs">
              Log in
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}
