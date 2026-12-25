'use client';

import { useState } from 'react';
import { Sparkles, Send, ShieldCheck, AlertCircle } from 'lucide-react';
import { api, ApiError } from '@/lib/api';

interface QaEntry {
  id: string;
  question: string;
  answer: string;
  source: 'ai' | 'fallback';
  grounded: boolean;
}

const SUGGESTIONS = [
  'Who is the top scorer?',
  'How many wickets have fallen?',
  'What is the current run rate?',
  'Who is bowling?',
  'How many runs did the last over produce?',
  'Summarize the innings so far.',
];

export function AskAiPanel({ matchId }: { matchId: string }) {
  const [question, setQuestion] = useState('');
  const [loading, setLoading] = useState(false);
  const [history, setHistory] = useState<QaEntry[]>([]);

  const ask = async (q: string) => {
    const cleaned = q.trim();
    if (!cleaned || loading) return;
    setLoading(true);
    setQuestion('');
    try {
      const res = await api.askMatch(matchId, cleaned);
      setHistory((prev) => [
        ...prev,
        {
          id: `${Date.now()}`,
          question: cleaned,
          answer: res.answer,
          source: res.source,
          grounded: res.grounded,
        },
      ]);
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'Unable to reach AI assistant.';
      setHistory((prev) => [
        ...prev,
        {
          id: `${Date.now()}`,
          question: cleaned,
          answer: msg,
          source: 'fallback',
          grounded: false,
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="rounded-2xl border border-violet-500/30 bg-gradient-to-b from-[#171630]/90 to-[#111827]/95 flex flex-col h-[520px] overflow-hidden">
      <div className="px-5 py-3.5 border-b border-violet-500/20 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="h-7 w-7 rounded-lg bg-violet-500/20 border border-violet-400/40 flex items-center justify-center">
            <Sparkles className="h-4 w-4 text-violet-300" />
          </div>
          <div>
            <h3 className="font-display font-bold text-sm text-white">Ask the Match</h3>
            <p className="text-[11px] text-slate-400">Grounded strictly in live database facts</p>
          </div>
        </div>
        <span className="inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-full bg-violet-500/15 text-violet-200 border border-violet-400/30">
          <ShieldCheck className="h-3 w-3" /> Verified
        </span>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {history.length === 0 ? (
          <div className="space-y-4 py-4">
            <p className="text-sm text-slate-300 text-center">
              Ask any question about the live match. If the data is unavailable, the assistant will say so honestly.
            </p>
            <div className="flex flex-wrap gap-2 justify-center">
              {SUGGESTIONS.map((s) => (
                <button
                  key={s}
                  onClick={() => void ask(s)}
                  className="text-xs px-3 py-2 rounded-xl bg-surface/90 border border-slate-700/80 text-slate-200 hover:border-violet-400/60 hover:text-white transition"
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        ) : (
          history.map((item) => (
            <div key={item.id} className="space-y-2">
              <div className="flex justify-end">
                <div className="max-w-[82%] rounded-2xl px-3.5 py-2 bg-violet-500/20 border border-violet-400/30 text-sm text-white">
                  {item.question}
                </div>
              </div>
              <div className="flex justify-start">
                <div className="max-w-[88%] rounded-2xl px-4 py-3 bg-surface border border-slate-800 text-sm text-slate-100 space-y-1.5">
                  <p className="leading-relaxed">{item.answer}</p>
                  <div className="flex items-center gap-2 text-[10px]">
                    {item.grounded ? (
                      <span className="inline-flex items-center gap-1 text-accent">
                        <ShieldCheck className="h-3 w-3" /> Grounded in DB
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-amber-300">
                        <AlertCircle className="h-3 w-3" /> Data unavailable
                      </span>
                    )}
                    <span className="text-slate-500 uppercase">
                      {item.source === 'ai' ? 'Gemini AI' : 'Deterministic'}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          ))
        )}
        {loading && (
          <div className="text-xs text-violet-300 animate-pulse px-2">Checking verified match facts...</div>
        )}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void ask(question);
        }}
        className="p-3.5 border-t border-violet-500/20 flex items-center gap-2 bg-canvas/50"
      >
        <input
          type="text"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder="Ask about score, wickets, top scorer..."
          className="flex-1 bg-canvas border border-slate-700 focus:border-violet-400/70 rounded-xl px-4 py-2.5 text-sm text-white placeholder:text-slate-500 outline-none"
        />
        <button
          type="submit"
          disabled={loading || !question.trim()}
          className="px-4 py-2.5 rounded-xl bg-violet-500 hover:bg-violet-400 text-white font-semibold text-sm transition disabled:opacity-50 inline-flex items-center gap-1.5"
          aria-label="Ask AI assistant"
        >
          <Send className="h-4 w-4" />
        </button>
      </form>
    </div>
  );
}
