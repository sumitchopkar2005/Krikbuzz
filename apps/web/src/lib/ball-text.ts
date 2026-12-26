import type { BallDto } from '@krikbuzz/contracts';
import { DISMISSAL_LABELS } from '@krikbuzz/shared';

type HeadlineInput = Pick<BallDto, 'eventType' | 'isWicket' | 'totalRuns' | 'batRuns' | 'extraRuns'>;

export function ballHeadline(ball: HeadlineInput): string {
  switch (ball.eventType) {
    case 'FOUR':
      return 'FOUR!';
    case 'SIX':
      return 'SIX!';
    case 'WICKET':
      return 'WICKET!';
    case 'DOT':
      return 'Dot ball';
    case 'SINGLE':
      return '1 run';
    case 'TWO':
      return '2 runs';
    case 'THREE':
      return '3 runs';
    case 'WIDE':
      return ball.totalRuns > 1 ? `Wide + ${ball.totalRuns - 1}` : 'Wide';
    case 'NO_BALL':
      return ball.batRuns > 0 ? `No ball + ${ball.batRuns}` : 'No ball';
    case 'BYE':
      return `${ball.totalRuns} ${ball.totalRuns === 1 ? 'bye' : 'byes'}`;
    case 'LEG_BYE':
      return `${ball.totalRuns} leg ${ball.totalRuns === 1 ? 'bye' : 'byes'}`;
    default:
      return `${ball.totalRuns} runs`;
  }
}

export function ballDetail(ball: Pick<BallDto, 'extraType' | 'dismissalType' | 'isFreeHit'>): string {
  if (ball.dismissalType)
    return `Dismissal: ${DISMISSAL_LABELS[ball.dismissalType] ?? ball.dismissalType.toLowerCase()}`;
  if (ball.extraType === 'WIDE') return 'Illegal delivery · 1 run penalty + runs scored';
  if (ball.extraType === 'NO_BALL') return 'Illegal delivery · 1 run penalty · next ball is a free hit';
  if (ball.extraType === 'BYE') return 'Legal delivery · runs scored as byes, not credited to the batter';
  if (ball.extraType === 'LEG_BYE') return 'Legal delivery · runs scored as leg byes, not credited to the batter';
  if (ball.isFreeHit) return 'Free hit delivery · batter cannot be dismissed';
  return 'Legal delivery';
}
