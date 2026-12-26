import { BALLS_PER_OVER } from './overs';

/** Round to two decimal places, guarding against NaN / Infinity. */
export function round2(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round(value * 100) / 100;
}

function safeNonNegative(value: number): number {
  if (!Number.isFinite(value) || value < 0) return 0;
  return value;
}

/** Current run rate: runs per over. Returns 0 when no legal balls have been bowled. */
export function computeRunRate(runs: number, legalBalls: number): number {
  const balls = safeNonNegative(legalBalls);
  if (balls === 0) return 0;
  return round2((safeNonNegative(runs) * BALLS_PER_OVER) / balls);
}

/** Required run rate for a chase. Returns null when there is nothing to chase or no balls left. */
export function computeRequiredRunRate(runsNeeded: number, ballsRemaining: number): number | null {
  if (!Number.isFinite(runsNeeded)) return null;
  if (runsNeeded <= 0) return 0;
  const balls = safeNonNegative(ballsRemaining);
  if (balls === 0) return null;
  return round2((runsNeeded * BALLS_PER_OVER) / balls);
}

/** Batting strike rate: runs per 100 balls. Returns 0 when the batter has faced no balls. */
export function computeStrikeRate(runs: number, balls: number): number {
  const faced = safeNonNegative(balls);
  if (faced === 0) return 0;
  return round2((safeNonNegative(runs) / faced) * 100);
}

/** Bowling economy: runs conceded per over. Returns 0 when no legal balls were bowled. */
export function computeEconomy(runsConceded: number, legalBalls: number): number {
  const balls = safeNonNegative(legalBalls);
  if (balls === 0) return 0;
  return round2((safeNonNegative(runsConceded) * BALLS_PER_OVER) / balls);
}
