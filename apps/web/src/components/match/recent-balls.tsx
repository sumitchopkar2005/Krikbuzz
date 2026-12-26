import type { BallDto } from '@krikbuzz/contracts';
import { BallBadge } from './ball-badge';

/** Group deliveries (ascending by seq) into over buckets per innings, preserving order. */
export function groupBallsByOver(
  balls: BallDto[],
): Array<{ key: string; innings: number; over: number; balls: BallDto[] }> {
  const groups: Array<{ key: string; innings: number; over: number; balls: BallDto[] }> = [];
  for (const ball of balls) {
    const key = `${ball.innings}-${ball.over}`;
    const last = groups[groups.length - 1];
    if (last && last.key === key) {
      last.balls.push(ball);
    } else {
      groups.push({ key, innings: ball.innings, over: ball.over, balls: [ball] });
    }
  }
  return groups;
}

/**
 * Horizontal over-by-over rail of recent deliveries. Groups stay in
 * chronological order; each group is one over (illegal deliveries included).
 */
export function RecentBallsRail({ balls, className }: { balls: BallDto[]; className?: string }) {
  if (balls.length === 0) {
    return <p className="text-sm text-muted-foreground">No deliveries have been bowled yet.</p>;
  }
  const groups = groupBallsByOver(balls);
  return (
    <div className={className}>
      <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1" role="list" aria-label="Recent deliveries by over">
        {groups.map((group) => (
          <div
            key={group.key}
            role="listitem"
            className="shrink-0 rounded-lg border border-border bg-surface px-2.5 py-2"
          >
            <p className="mb-1.5 text-center text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
              {groups.length > 0 && groups[0]!.innings !== groups[groups.length - 1]!.innings
                ? `Inn ${group.innings} · `
                : ''}
              Ov {group.over}
            </p>
            <div className="flex items-center gap-1.5">
              {group.balls.map((ball) => (
                <BallBadge key={ball.id} ball={ball} size="md" />
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
