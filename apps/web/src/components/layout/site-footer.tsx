'use client';

import Link from 'next/link';
import { API_BASE_URL } from '@/lib/api';
import { useAuthStore } from '@/lib/auth-store';
import { Brand } from './brand';

const explore = [
  { href: '/matches/demo', label: 'Live match centre' },
  { href: '/matches', label: 'All matches' },
  { href: '/teams', label: 'Teams' },
  { href: '/matches/demo/scorecard', label: 'Demo scorecard' },
];

const guestAccount = [
  { href: '/login', label: 'Sign in' },
  { href: '/signup', label: 'Create account' },
];

const memberAccount = [
  { href: '/profile', label: 'Profile' },
  { href: '/settings', label: 'Settings' },
];

export function SiteFooter() {
  const user = useAuthStore((state) => state.user);
  const account = user ? memberAccount : guestAccount;
  return (
    <footer className="mt-16 bg-navy-950 text-slate-300">
      <div className="page-container grid gap-10 py-12 md:grid-cols-2 lg:grid-cols-4">
        <div className="space-y-4">
          <Brand />
          <p className="max-w-xs text-sm leading-relaxed text-slate-400">
            A real-time cricket match centre built around a deterministic simulation engine. Every delivery is persisted
            and every number is derived from those deliveries.
          </p>
          <p className="rounded-md border border-white/10 bg-white/5 px-3 py-2 text-xs leading-relaxed text-slate-400">
            Data notice: all teams, players, fixtures and results are synthetic simulation data, not real-world cricket.
          </p>
        </div>
        <div>
          <p className="mb-3 text-[11px] font-semibold uppercase tracking-[0.16em] text-slate-500">Explore</p>
          <ul className="space-y-2 text-sm">
            {explore.map((item) => (
              <li key={item.href}>
                <Link href={item.href} className="text-slate-300 transition-colors hover:text-white">
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <p className="mb-3 text-[11px] font-semibold uppercase tracking-[0.16em] text-slate-500">Account</p>
          <ul className="space-y-2 text-sm">
            {account.map((item) => (
              <li key={item.href}>
                <Link href={item.href} className="text-slate-300 transition-colors hover:text-white">
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <p className="mb-3 text-[11px] font-semibold uppercase tracking-[0.16em] text-slate-500">Developers</p>
          <ul className="space-y-2 text-sm">
            <li>
              <a
                href={`${API_BASE_URL}/api/docs`}
                target="_blank"
                rel="noreferrer"
                className="text-slate-300 transition-colors hover:text-white"
              >
                API documentation
              </a>
            </li>
            <li>
              <a
                href={`${API_BASE_URL}/api/openapi.json`}
                target="_blank"
                rel="noreferrer"
                className="text-slate-300 transition-colors hover:text-white"
              >
                OpenAPI specification
              </a>
            </li>
            <li>
              <a
                href={`${API_BASE_URL}/api/health`}
                target="_blank"
                rel="noreferrer"
                className="text-slate-300 transition-colors hover:text-white"
              >
                API health
              </a>
            </li>
          </ul>
        </div>
      </div>
      <div className="border-t border-white/10">
        <div className="page-container flex flex-col gap-2 py-5 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between">
          <p>© 2026 Krikbuzz Live · Phase 1 · Built for cricket fans.</p>
          <p>Simulated T20 cricket · Phase 1 foundation</p>
        </div>
      </div>
    </footer>
  );
}
