'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ShieldCheck } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

const SECTIONS = [
  { href: '/admin', label: 'Overview', exact: true },
  { href: '/admin/matches', label: 'Matches' },
  { href: '/admin/teams', label: 'Teams' },
  { href: '/admin/players', label: 'Players' },
  { href: '/admin/simulator', label: 'Simulator' },
  { href: '/admin/system', label: 'System health' },
  { href: '/admin/monitoring', label: 'AI & monitoring' },
  { href: '/admin/audit-logs', label: 'Audit logs' },
] as const;

export function AdminShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();

  const isActive = (href: string, exact?: boolean) =>
    exact ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);

  return (
    <div className="page-container py-6 sm:py-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="eyebrow">Operations</p>
          <h1 className="mt-1 text-3xl font-bold sm:text-4xl">Admin</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Monitor and operate the simulated cricket platform. Every action is audited.
          </p>
        </div>
        <Badge variant="accent" className="gap-1.5 py-1 normal-case">
          <ShieldCheck className="size-3.5" aria-hidden /> Administrator · enforced by the API
        </Badge>
      </div>

      <nav
        aria-label="Admin sections"
        className="no-scrollbar mt-5 flex gap-0.5 overflow-x-auto border-b border-border"
      >
        {SECTIONS.map((section) => {
          const active = isActive(section.href, 'exact' in section ? section.exact : false);
          return (
            <Link
              key={section.href}
              href={section.href}
              aria-current={active ? 'page' : undefined}
              className={cn(
                'relative inline-flex h-11 shrink-0 items-center px-3 text-sm font-semibold text-muted-foreground transition-colors hover:text-foreground sm:px-3.5',
                active &&
                  'text-foreground after:absolute after:inset-x-3 after:bottom-0 after:h-[2.5px] after:rounded-full after:bg-accent sm:after:inset-x-3.5',
              )}
            >
              {section.label}
            </Link>
          );
        })}
      </nav>

      <div className="pt-6">{children}</div>
    </div>
  );
}
