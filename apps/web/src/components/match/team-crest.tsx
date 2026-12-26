import type { TeamDto } from '@krikbuzz/contracts';
import { cn } from '@/lib/utils';

const SIZES = {
  xs: 'size-5',
  sm: 'size-7',
  md: 'size-9',
  lg: 'size-12',
  xl: 'size-16 sm:size-20',
} as const;

export function TeamCrest({
  team,
  size = 'md',
  className,
}: {
  team: Pick<TeamDto, 'name' | 'shortName' | 'logo'>;
  size?: keyof typeof SIZES;
  className?: string;
}) {
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-card ring-1 ring-border',
        SIZES[size],
        className,
      )}
    >
      <img src={team.logo} alt={`${team.name} crest`} className="size-full object-contain" loading="lazy" />
    </span>
  );
}
