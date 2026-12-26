import Link from 'next/link';
import { cn } from '@/lib/utils';

export function BrandMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 40" className={cn('size-9 shrink-0', className)} role="img" aria-label="Krikbuzz Live">
      <rect x="1" y="1" width="38" height="38" rx="10" fill="#0E1F36" />
      <rect x="1" y="1" width="38" height="38" rx="10" fill="none" stroke="#24895F" strokeWidth="1.5" />
      <circle cx="20" cy="20" r="10.5" fill="#F5F8FC" />
      <path
        d="M19 9.8c-2.8 5.6-2.8 14.8 0 20.4"
        fill="none"
        stroke="#0E1F36"
        strokeWidth="1.4"
        strokeDasharray="2.2 2"
        strokeLinecap="round"
      />
      <path d="M23.5 11.2c1.7 5-.1 12.7-4 17.4" fill="none" stroke="#24895F" strokeWidth="2" strokeLinecap="round" />
      <circle cx="29.4" cy="11.5" r="2.4" fill="#E5484D" />
    </svg>
  );
}

export function Brand({ className, compact = false }: { className?: string; compact?: boolean }) {
  return (
    <Link
      href="/"
      className={cn(
        'inline-flex items-center gap-2.5 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
        className,
      )}
      aria-label="Krikbuzz Live home"
    >
      <BrandMark />
      {compact ? null : (
        <span className="flex items-baseline gap-1.5">
          <span className="font-display text-[24px] font-bold uppercase leading-none tracking-tight">Krikbuzz</span>
          <span className="rounded bg-live px-1.5 py-[3px] text-[10px] font-bold uppercase leading-none tracking-[0.12em] text-white">
            Live
          </span>
        </span>
      )}
    </Link>
  );
}
