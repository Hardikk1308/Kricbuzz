'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { LogIn } from 'lucide-react';
import { useAuth, useToast } from '@/components/Providers';
import { ApiError } from '@/lib/api';

export default function LoginPage() {
  const router = useRouter();
  const { login } = useAuth();
  const { pushToast } = useToast();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const user = await login(email, password);
      pushToast(`Welcome back, ${user.name}!`, 'success');
      router.push(user.role === 'admin' ? '/admin' : '/matches/demo');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Login failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-md mx-auto py-10">
      <div className="glass-card rounded-3xl p-7 space-y-6">
        <div>
          <div className="h-11 w-11 rounded-2xl bg-accent/15 border border-accent/40 flex items-center justify-center mb-4">
            <LogIn className="h-5 w-5 text-accent" />
          </div>
          <h1 className="font-display font-bold text-2xl text-white">Welcome back</h1>
          <p className="text-sm text-slate-400 mt-1">Sign in to predict overs, chat live, and track your rank.</p>
        </div>

        {error && (
          <div className="p-3 rounded-xl bg-danger/15 border border-danger/40 text-danger text-sm">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1.5">Email</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="fan@example.com"
              className="w-full rounded-xl bg-canvas border border-slate-700 focus:border-accent/70 px-4 py-2.5 text-sm text-white outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1.5">Password</label>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full rounded-xl bg-canvas border border-slate-700 focus:border-accent/70 px-4 py-2.5 text-sm text-white outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 rounded-xl bg-accent text-canvas font-bold text-sm hover:bg-lime-300 transition disabled:opacity-50 shadow-glow"
          >
            {loading ? 'Signing in...' : 'Sign in'}
          </button>
        </form>

        <p className="text-center text-sm text-slate-400">
          New to Krikbuzz Live?{' '}
          <Link href="/signup" className="text-accent font-semibold hover:underline">
            Create an account
          </Link>
        </p>
      </div>
    </div>
  );
}
