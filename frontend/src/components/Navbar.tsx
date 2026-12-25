'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState } from 'react';
import { Menu, X, Shield, Trophy, Radio, User, LogOut, Zap } from 'lucide-react';
import { useAuth } from './Providers';

export function Navbar() {
  const pathname = usePathname();
  const { user, logout } = useAuth();
  const [open, setOpen] = useState(false);

  const navLinks = [
    { href: '/', label: 'Live Home', icon: Radio },
    { href: '/matches/demo', label: 'Match Centre', icon: Zap },
    { href: '/leaderboard', label: 'Leaderboard', icon: Trophy },
  ];

  if (user?.role === 'admin') {
    navLinks.push({ href: '/admin', label: 'Admin', icon: Shield });
  }

  return (
    <header className="sticky top-0 z-40 border-b border-slate-800/80 bg-canvas/85 backdrop-blur-xl">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
        <Link href="/" className="flex items-center gap-2.5 group">
          <div className="h-9 w-9 rounded-xl bg-accent/15 border border-accent/40 flex items-center justify-center shadow-glow group-hover:bg-accent/25 transition">
            <span className="font-display font-black text-accent text-lg">K</span>
          </div>
          <div className="leading-tight">
            <div className="font-display font-bold text-lg tracking-tight text-white flex items-center gap-1.5">
              Krikbuzz <span className="text-accent">Live</span>
            </div>
            <div className="text-[10px] uppercase tracking-[0.2em] text-slate-400 hidden sm:block">
              Match Intelligence
            </div>
          </div>
        </Link>

        {/* Desktop Nav */}
        <nav className="hidden md:flex items-center gap-1">
          {navLinks.map((item) => {
            const Icon = item.icon;
            const active =
              item.href === '/' ? pathname === '/' : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`px-3.5 py-2 rounded-lg text-sm font-medium flex items-center gap-2 transition ${
                  active
                    ? 'bg-accent/15 text-accent border border-accent/30'
                    : 'text-slate-300 hover:text-white hover:bg-slate-800/60'
                }`}
              >
                <Icon className="h-4 w-4" />
                {item.label}
              </Link>
            );
          })}
        </nav>

        {/* Auth Actions */}
        <div className="hidden md:flex items-center gap-2.5">
          {user ? (
            <>
              <Link
                href="/profile"
                className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-surface border border-slate-800 hover:border-slate-700 transition text-sm"
              >
                <div className="h-6 w-6 rounded-full bg-accent/20 text-accent text-xs font-bold flex items-center justify-center">
                  {user.name.slice(0, 1).toUpperCase()}
                </div>
                <span className="text-slate-200 max-w-[120px] truncate">{user.name}</span>
                {user.role === 'admin' && (
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 uppercase font-semibold">
                    Admin
                  </span>
                )}
              </Link>
              <button
                onClick={logout}
                className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800/70 transition"
                title="Sign out"
                aria-label="Sign out"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </>
          ) : (
            <>
              <Link
                href="/login"
                className="px-3.5 py-2 rounded-lg text-sm font-medium text-slate-200 hover:text-white hover:bg-slate-800/60 transition"
              >
                Log in
              </Link>
              <Link
                href="/signup"
                className="px-4 py-2 rounded-lg text-sm font-semibold bg-accent text-canvas hover:bg-lime-300 transition shadow-glow"
              >
                Sign up
              </Link>
            </>
          )}
        </div>

        {/* Mobile menu button */}
        <button
          onClick={() => setOpen((o) => !o)}
          className="md:hidden p-2 rounded-lg text-slate-300 hover:bg-slate-800/70"
          aria-label="Toggle navigation menu"
        >
          {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {/* Mobile Dropdown */}
      {open && (
        <div className="md:hidden border-t border-slate-800 bg-surface/95 backdrop-blur-xl px-4 py-3 space-y-1.5">
          {navLinks.map((item) => {
            const Icon = item.icon;
            const active =
              item.href === '/' ? pathname === '/' : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setOpen(false)}
                className={`flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm font-medium ${
                  active ? 'bg-accent/15 text-accent' : 'text-slate-200 hover:bg-slate-800/60'
                }`}
              >
                <Icon className="h-4 w-4" />
                {item.label}
              </Link>
            );
          })}
          <div className="pt-2 border-t border-slate-800 flex items-center gap-2">
            {user ? (
              <>
                <Link
                  href="/profile"
                  onClick={() => setOpen(false)}
                  className="flex-1 flex items-center gap-2 px-3 py-2 rounded-lg bg-slate-800/60 text-sm text-white"
                >
                  <User className="h-4 w-4 text-accent" />
                  {user.name}
                </Link>
                <button
                  onClick={() => {
                    logout();
                    setOpen(false);
                  }}
                  className="px-3 py-2 rounded-lg bg-danger/15 text-danger text-sm font-medium"
                >
                  Logout
                </button>
              </>
            ) : (
              <>
                <Link
                  href="/login"
                  onClick={() => setOpen(false)}
                  className="flex-1 text-center px-3 py-2 rounded-lg bg-slate-800 text-slate-100 text-sm font-medium"
                >
                  Log in
                </Link>
                <Link
                  href="/signup"
                  onClick={() => setOpen(false)}
                  className="flex-1 text-center px-3 py-2 rounded-lg bg-accent text-canvas text-sm font-semibold"
                >
                  Sign up
                </Link>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
