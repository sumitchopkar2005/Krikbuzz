import { MATCH_STATUS_LABELS, type MatchStatusValue } from '@krikbuzz/shared';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

export function StatusBadge({ status, className }: { status: MatchStatusValue; className?: string }) {
  if (status === 'live') {
    return (
      <Badge variant="live" className={cn('gap-1.5', className)}>
        <span className="live-dot !bg-white !shadow-none" aria-hidden />
        Live
      </Badge>
    );
  }
  if (status === 'completed')
    return (
      <Badge variant="muted" className={className}>
        Completed
      </Badge>
    );
  if (status === 'upcoming')
    return (
      <Badge variant="info" className={className}>
        Upcoming
      </Badge>
    );
  if (status === 'innings_break')
    return (
      <Badge variant="warning" className={className}>
        Innings break
      </Badge>
    );
  return (
    <Badge variant="destructive" className={className}>
      {MATCH_STATUS_LABELS[status]}
    </Badge>
  );
}
