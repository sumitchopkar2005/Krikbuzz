import type { FormatConfig, ProbabilityConfig } from './types';

export const DEFAULT_FORMAT: FormatConfig = {
  name: 'T20',
  oversPerInnings: 20,
  maxOversPerBowler: 4,
};

/**
 * Default per-delivery probabilities. They are tuned to produce realistic T20
 * scores (roughly 150-185 in 20 overs) and are fully overridable per match.
 */
export const DEFAULT_PROBABILITIES: ProbabilityConfig = {
  wide: 0.022,
  noBall: 0.012,
  bye: 0.008,
  legBye: 0.022,
  wicket: 0.046,
  dot: 0.34,
  one: 0.33,
  two: 0.09,
  three: 0.01,
  four: 0.115,
  six: 0.052,
  dismissal: {
    bowled: 0.2,
    caught: 0.56,
    lbw: 0.12,
    stumped: 0.07,
    runOut: 0.05,
  },
};

type ProbabilityOverrides = Partial<Omit<ProbabilityConfig, 'dismissal'>> & {
  dismissal?: Partial<ProbabilityConfig['dismissal']>;
};

export function resolveProbabilities(overrides?: ProbabilityOverrides): ProbabilityConfig {
  if (!overrides) return cloneProbabilities(DEFAULT_PROBABILITIES);
  return {
    wide: overrides.wide ?? DEFAULT_PROBABILITIES.wide,
    noBall: overrides.noBall ?? DEFAULT_PROBABILITIES.noBall,
    bye: overrides.bye ?? DEFAULT_PROBABILITIES.bye,
    legBye: overrides.legBye ?? DEFAULT_PROBABILITIES.legBye,
    wicket: overrides.wicket ?? DEFAULT_PROBABILITIES.wicket,
    dot: overrides.dot ?? DEFAULT_PROBABILITIES.dot,
    one: overrides.one ?? DEFAULT_PROBABILITIES.one,
    two: overrides.two ?? DEFAULT_PROBABILITIES.two,
    three: overrides.three ?? DEFAULT_PROBABILITIES.three,
    four: overrides.four ?? DEFAULT_PROBABILITIES.four,
    six: overrides.six ?? DEFAULT_PROBABILITIES.six,
    dismissal: {
      bowled: overrides.dismissal?.bowled ?? DEFAULT_PROBABILITIES.dismissal.bowled,
      caught: overrides.dismissal?.caught ?? DEFAULT_PROBABILITIES.dismissal.caught,
      lbw: overrides.dismissal?.lbw ?? DEFAULT_PROBABILITIES.dismissal.lbw,
      stumped: overrides.dismissal?.stumped ?? DEFAULT_PROBABILITIES.dismissal.stumped,
      runOut: overrides.dismissal?.runOut ?? DEFAULT_PROBABILITIES.dismissal.runOut,
    },
  };
}

export function cloneProbabilities(p: ProbabilityConfig): ProbabilityConfig {
  return { ...p, dismissal: { ...p.dismissal } };
}
