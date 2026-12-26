import type { BallDto } from '@krikbuzz/contracts';
import { EVENT_BADGES, type BallEventType } from '@krikbuzz/shared';
import { cn } from '@/lib/utils';

const STYLES: Record<BallEventType, string> = {
  DOT: 'bg-secondary text-muted-foreground border-transparent',
  SINGLE: 'bg-sky-100 text-sky-800 border-sky-200 dark:bg-sky-500/15 dark:text-sky-300 dark:border-sky-500/25',
  TWO: 'bg-sky-100 text-sky-800 border-sky-200 dark:bg-sky-500/15 dark:text-sky-300 dark:border-sky-500/25',
  THREE: 'bg-sky-100 text-sky-800 border-sky-200 dark:bg-sky-500/15 dark:text-sky-300 dark:border-sky-500/25',
  FOUR: 'bg-pitch-600 text-white border-pitch-700',
  SIX: 'bg-pitch-800 text-white border-pitch-900 dark:bg-pitch-500 dark:border-pitch-400',
  WICKET: 'bg-live text-white border-live',
  WIDE: 'bg-amber-100 text-amber-900 border-amber-300 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30',
  NO_BALL:
    'bg-amber-100 text-amber-900 border-amber-300 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30',
  BYE: 'bg-amber-100 text-amber-900 border-amber-300 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30',
  LEG_BYE:
    'bg-amber-100 text-amber-900 border-amber-300 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30',
};

export function BallBadge({
  ball,
  eventType,
  size = 'md',
  className,
}: {
  ball?: Pick<BallDto, 'eventType'>;
  eventType?: BallEventType;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}) {
  const type = eventType ?? ball?.eventType ?? 'DOT';
  const label = EVENT_BADGES[type];
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center justify-center rounded-full border font-display font-bold uppercase leading-none tabular-nums',
        size === 'sm' && 'size-6 text-[11px]',
        size === 'md' && 'size-8 text-xs',
        size === 'lg' && 'size-10 text-sm',
        STYLES[type],
        className,
      )}
      aria-label={type === 'DOT' ? 'Dot ball' : `${label}${type === 'WICKET' ? ' wicket' : ''}`}
    >
      {label}
    </span>
  );
}
