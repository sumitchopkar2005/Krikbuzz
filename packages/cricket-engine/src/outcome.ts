import type { Rng } from './rng';
import type { DeliveryPlan, MatchState, ProbabilityConfig } from './types';

function pickNoBallRuns(rng: Rng): number {
  return rng.pickWeighted<number>([
    { value: 0, weight: 0.45 },
    { value: 1, weight: 0.3 },
    { value: 2, weight: 0.08 },
    { value: 4, weight: 0.12 },
    { value: 6, weight: 0.05 },
  ]);
}

function pickWicket(rng: Rng, p: ProbabilityConfig): DeliveryPlan {
  const dismissal = rng.pickWeighted<'BOWLED' | 'CAUGHT' | 'LBW' | 'STUMPED' | 'RUN_OUT'>([
    { value: 'BOWLED', weight: p.dismissal.bowled },
    { value: 'CAUGHT', weight: p.dismissal.caught },
    { value: 'LBW', weight: p.dismissal.lbw },
    { value: 'STUMPED', weight: p.dismissal.stumped },
    { value: 'RUN_OUT', weight: p.dismissal.runOut },
  ]);
  if (dismissal === 'RUN_OUT') {
    return { kind: 'RUN_OUT', dismissedEnd: rng.next() < 0.55 ? 'NON_STRIKER' : 'STRIKER' };
  }
  return { kind: 'WICKET', dismissalType: dismissal };
}

/**
 * Choose the outcome of the next delivery.
 *
 * Extras are rolled first as absolute per-delivery probabilities. For legal
 * balls, weights for dot / runs / boundaries / wicket are modified by match
 * phase (powerplay, middle, death) and chase pressure, then sampled.
 */
export function generateDeliveryPlan(state: MatchState, rng: Rng): DeliveryPlan {
  const innings = state.innings[state.currentInningsIndex];
  if (!innings) throw new Error('No innings available');
  const p = state.probabilities;
  const totalOvers = state.format.oversPerInnings;
  const overNumber = Math.floor(innings.legalBalls / 6) + 1;

  const powerplayEnd = Math.min(6, Math.max(1, Math.floor(totalOvers * 0.3)));
  const deathStart = Math.max(powerplayEnd + 1, totalOvers - 3);
  const phase: 'powerplay' | 'middle' | 'death' =
    overNumber <= powerplayEnd ? 'powerplay' : overNumber >= deathStart ? 'death' : 'middle';

  let pressure = 0;
  if (innings.number === 2 && innings.target !== null) {
    const ballsLeft = Math.max(0, totalOvers * 6 - innings.legalBalls);
    const need = Math.max(0, innings.target - innings.totalRuns);
    const requiredRate = ballsLeft > 0 ? (need * 6) / ballsLeft : 0;
    pressure = Math.min(1.5, Math.max(0, (requiredRate - 8) / 6));
  }

  const extrasMult = innings.number === 2 ? 1 + pressure * 0.25 : 1;
  const pWide = p.wide * extrasMult;
  const pNoBall = p.noBall * extrasMult;
  const roll = rng.next();

  if (roll < pWide) return { kind: 'WIDE', runs: 1 };
  if (roll < pWide + pNoBall) return { kind: 'NO_BALL', batRuns: pickNoBallRuns(rng) };
  if (roll < pWide + pNoBall + p.bye) return { kind: 'BYE', runs: rng.next() < 0.12 ? 2 : 1 };
  if (roll < pWide + pNoBall + p.bye + p.legBye) {
    return { kind: 'LEG_BYE', runs: rng.next() < 0.15 ? 2 : 1 };
  }
  // Anything past the extras window is a legal delivery off the bat.

  const boundaryMult =
    phase === 'death' ? 1.32 + pressure * 0.2 : phase === 'powerplay' ? 1.05 : 0.88 + pressure * 0.12;
  const sixMult = phase === 'death' ? 1.55 + pressure * 0.35 : phase === 'powerplay' ? 1.0 : 0.82 + pressure * 0.2;
  const wicketMult = phase === 'death' ? 1.28 + pressure * 0.3 : phase === 'powerplay' ? 0.95 : 0.86 + pressure * 0.15;
  const dotMult = phase === 'death' ? 0.82 : phase === 'powerplay' ? 1.0 : 1.04;
  const oneMult = phase === 'death' ? 0.95 : phase === 'middle' ? 1.06 : 1.0;

  // No dismissal off the bat on a free hit.
  const wicketWeight = innings.freeHit ? 0 : p.wicket * wicketMult;

  const pick = rng.pickWeighted<'DOT' | 'ONE' | 'TWO' | 'THREE' | 'FOUR' | 'SIX' | 'WICKET'>([
    { value: 'DOT', weight: p.dot * dotMult },
    { value: 'ONE', weight: p.one * oneMult },
    { value: 'TWO', weight: p.two },
    { value: 'THREE', weight: p.three },
    { value: 'FOUR', weight: p.four * boundaryMult },
    { value: 'SIX', weight: p.six * sixMult },
    { value: 'WICKET', weight: wicketWeight },
  ]);

  switch (pick) {
    case 'DOT':
      return { kind: 'RUNS', batRuns: 0 };
    case 'ONE':
      return { kind: 'RUNS', batRuns: 1 };
    case 'TWO':
      return { kind: 'RUNS', batRuns: 2 };
    case 'THREE':
      return { kind: 'RUNS', batRuns: 3 };
    case 'FOUR':
      return { kind: 'RUNS', batRuns: 4 };
    case 'SIX':
      return { kind: 'RUNS', batRuns: 6 };
    case 'WICKET':
      return pickWicket(rng, p);
  }
}
