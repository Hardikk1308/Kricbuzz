'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { UserPlus } from 'lucide-react';
import { useAuth, useToast } from '@/components/Providers';
import { ApiError } from '@/lib/api';

export default function SignupPage() {
  const router = useRouter();
  const { signup } = useAuth();
  const { pushToast } = useToast();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const user = await signup(name, email, password);
      pushToast(`Welcome to Krikbuzz Live, ${user.name}!`, 'success');
      router.push('/matches/demo');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Signup failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-md mx-auto py-10">
      <div className="glass-card rounded-3xl p-7 space-y-6">
        <div>
          <div className="h-11 w-11 rounded-2xl bg-accent/15 border border-accent/40 flex items-center justify-center mb-4">
            <UserPlus className="h-5 w-5 text-accent" />
          </div>
          <h1 className="font-display font-bold text-2xl text-white">Join Krikbuzz Live</h1>
          <p className="text-sm text-slate-400 mt-1">Create your free fan account to compete and chat live.</p>
        </div>

        {error && (
          <div className="p-3 rounded-xl bg-danger/15 border border-danger/40 text-danger text-sm">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1.5">Display Name</label>
            <input
              type="text"
              required
              minLength={2}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Virat Fan"
              className="w-full rounded-xl bg-canvas border border-slate-700 focus:border-accent/70 px-4 py-2.5 text-sm text-white outline-none"
            />
          </div>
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
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Min 6 characters"
              className="w-full rounded-xl bg-canvas border border-slate-700 focus:border-accent/70 px-4 py-2.5 text-sm text-white outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 rounded-xl bg-accent text-canvas font-bold text-sm hover:bg-lime-300 transition disabled:opacity-50 shadow-glow"
          >
            {loading ? 'Creating account...' : 'Create fan account'}
          </button>
        </form>

        <p className="text-center text-sm text-slate-400">
          Already have an account?{' '}
          <Link href="/login" className="text-accent font-semibold hover:underline">
            Log in
          </Link>
        </p>
      </div>
    </div>
  );
}
