'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cn } from '@/lib/utils';

const TABS = [
  { segment: '', label: 'Live' },
  { segment: '/scorecard', label: 'Scorecard' },
  { segment: '/commentary', label: 'Commentary' },
  { segment: '/stats', label: 'Statistics' },
  { segment: '/info', label: 'Match info' },
  { segment: '/predictions', label: 'Predictions' },
  { segment: '/chat', label: 'Chat' },
  { segment: '/ask', label: 'Ask AI' },
] as const;

export function MatchTabs({ matchId }: { matchId: string }) {
  const pathname = usePathname();
  const base = `/matches/${matchId}`;

  return (
    <nav
      aria-label="Match centre"
      className="sticky top-16 z-30 -mx-4 mt-4 border-b border-border bg-background/92 px-4 backdrop-blur supports-[backdrop-filter]:bg-background/80 sm:mx-0 sm:rounded-b-lg sm:px-1"
    >
      <ul className="no-scrollbar flex items-center gap-1 overflow-x-auto">
        {TABS.map((tab) => {
          const href = `${base}${tab.segment}`;
          const active = tab.segment === '' ? pathname === base : pathname === href || pathname.startsWith(`${href}/`);
          return (
            <li key={tab.segment} className="shrink-0">
              <Link
                href={href}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'relative inline-flex h-11 items-center px-3 text-sm font-semibold text-muted-foreground transition-colors hover:text-foreground sm:px-4',
                  active &&
                    'text-foreground after:absolute after:inset-x-3 after:bottom-0 after:h-[2.5px] after:rounded-full after:bg-accent sm:after:inset-x-4',
                )}
              >
                {tab.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
