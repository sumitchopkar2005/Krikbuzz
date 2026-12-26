import { describe, expect, it } from 'vitest';
import {
  BALLS_PER_OVER,
  computeEconomy,
  computeRequiredRunRate,
  computeRunRate,
  computeStrikeRate,
  formatBallSlot,
  formatOvers,
  nextBallPosition,
  oversToBalls,
  round2,
} from '@krikbuzz/shared';

describe('overs helpers', () => {
  it('formats legal balls as cricket over notation, never decimal overs', () => {
    expect(formatOvers(0)).toBe('0.0');
    expect(formatOvers(1)).toBe('0.1');
    expect(formatOvers(6)).toBe('1.0');
    expect(formatOvers(34)).toBe('5.4');
    expect(formatOvers(120)).toBe('20.0');
    expect(formatOvers(-3)).toBe('0.0');
    expect(formatOvers(Number.NaN)).toBe('0.0');
  });

  it('converts over notation and numbers into legal balls', () => {
    expect(oversToBalls('0.0')).toBe(0);
    expect(oversToBalls('1.0')).toBe(6);
    expect(oversToBalls('5.4')).toBe(34);
    expect(oversToBalls('20.0')).toBe(120);
    expect(oversToBalls(5.4)).toBe(34);
    expect(oversToBalls(1)).toBe(6);
    expect(oversToBalls('not-overs')).toBe(0);
    expect(oversToBalls(-5)).toBe(0);
    expect(BALLS_PER_OVER).toBe(6);
  });

  it('round-trips every legal ball count through formatOvers and oversToBalls', () => {
    for (let balls = 0; balls <= 120; balls += 1) {
      expect(oversToBalls(formatOvers(balls))).toBe(balls);
    }
  });

  it('labels ball slots and computes the next delivery position', () => {
    expect(formatBallSlot(6, 3)).toBe('6.3');
    expect(formatBallSlot(0, 0)).toBe('1.1');
    expect(formatBallSlot(2, 9)).toBe('2.6');
    expect(nextBallPosition(0)).toEqual({ over: 1, ballInOver: 1 });
    expect(nextBallPosition(5)).toEqual({ over: 1, ballInOver: 6 });
    expect(nextBallPosition(6)).toEqual({ over: 2, ballInOver: 1 });
    expect(nextBallPosition(34)).toEqual({ over: 6, ballInOver: 5 });
  });
});

describe('rate helpers', () => {
  it('computes run rate and guards zero or invalid denominators', () => {
    expect(computeRunRate(120, 72)).toBe(10);
    expect(computeRunRate(85, 60)).toBe(8.5);
    expect(computeRunRate(0, 0)).toBe(0);
    expect(computeRunRate(50, 0)).toBe(0);
    expect(computeRunRate(50, -6)).toBe(0);
    expect(computeRunRate(Number.NaN, 12)).toBe(0);
  });

  it('computes required run rate with sensible null cases', () => {
    expect(computeRequiredRunRate(30, 12)).toBe(15);
    expect(computeRequiredRunRate(0, 12)).toBe(0);
    expect(computeRequiredRunRate(-4, 12)).toBe(0);
    expect(computeRequiredRunRate(10, 0)).toBeNull();
    expect(computeRequiredRunRate(Number.NaN, 12)).toBeNull();
  });

  it('computes batting strike rate and bowling economy with zero guards', () => {
    expect(computeStrikeRate(50, 40)).toBe(125);
    expect(computeStrikeRate(1, 3)).toBe(33.33);
    expect(computeStrikeRate(0, 0)).toBe(0);
    expect(computeStrikeRate(20, 0)).toBe(0);
    expect(computeEconomy(60, 60)).toBe(6);
    expect(computeEconomy(7, 6)).toBe(7);
    expect(computeEconomy(10, 0)).toBe(0);
    expect(computeEconomy(0, 0)).toBe(0);
  });

  it('rounds safely', () => {
    expect(round2(1.006)).toBe(1.01);
    expect(round2(Number.POSITIVE_INFINITY)).toBe(0);
    expect(round2(Number.NaN)).toBe(0);
  });
});
