/**
 * Cricket over notation helpers.
 *
 * Krikbuzz Live never treats overs as decimal numbers. An over is always
 * 6 legal balls, and overs are formatted as `completedOvers.ballsInCurrentOver`
 * (for example 5.4 means 5 completed overs and 4 legal balls of the next over).
 */

export const BALLS_PER_OVER = 6;

/** Convert a count of legal balls into cricket over notation, e.g. 34 -> "5.4". */
export function formatOvers(legalBalls: number): string {
  if (!Number.isFinite(legalBalls) || legalBalls <= 0) return '0.0';
  const whole = Math.floor(legalBalls / BALLS_PER_OVER);
  const balls = legalBalls % BALLS_PER_OVER;
  return `${whole}.${balls}`;
}

/** Convert cricket over notation ("5.4") or a decimal number (5.4) into legal balls. */
export function oversToBalls(overs: string | number): number {
  if (typeof overs === 'number') {
    if (!Number.isFinite(overs) || overs < 0) return 0;
    const whole = Math.floor(overs);
    const frac = Math.round((overs - whole) * 10);
    return whole * BALLS_PER_OVER + Math.min(5, Math.max(0, frac));
  }
  const trimmed = overs.trim();
  if (!/^\d+(\.\d)?$/.test(trimmed)) return 0;
  const [wholePart, ballPart] = trimmed.split('.');
  const whole = Number(wholePart ?? 0);
  const balls = ballPart ? Number(ballPart) : 0;
  return whole * BALLS_PER_OVER + Math.min(5, Math.max(0, balls));
}

/** 1-based over number and 1-based ball slot for the next delivery. */
export function nextBallPosition(legalBallsBefore: number): { over: number; ballInOver: number } {
  const safe = Math.max(0, Math.floor(legalBallsBefore));
  return {
    over: Math.floor(safe / BALLS_PER_OVER) + 1,
    ballInOver: (safe % BALLS_PER_OVER) + 1,
  };
}

/**
 * Label of the slot a delivery was bowled in, e.g. "6.3" for the third slot of
 * the sixth over. Illegal deliveries (wide / no-ball) use the slot they were
 * bowled in without advancing the over.
 */
export function formatBallSlot(over: number, ballInOver: number): string {
  return `${Math.max(1, over)}.${Math.min(BALLS_PER_OVER, Math.max(1, ballInOver))}`;
}
