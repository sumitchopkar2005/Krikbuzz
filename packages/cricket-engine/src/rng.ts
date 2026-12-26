/**
 * Small deterministic PRNG (mulberry32). The state is a single uint32 that is
 * stored with the match state, so the same seed and delivery history always
 * reproduce the same sequence of outcomes across processes and restarts.
 */

export interface Rng {
  /** Current internal state. Persist this after consuming random numbers. */
  readonly state: number;
  /** Float in [0, 1). */
  next(): number;
  /** Integer in [0, maxExclusive). */
  int(maxExclusive: number): number;
  /** Pick one value using positive weights. */
  pickWeighted<T>(items: ReadonlyArray<{ value: T; weight: number }>): T;
}

export function createRng(seed: number): Rng {
  let a = seed >>> 0 || 0x9e3779b9;

  const next = (): number => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  return {
    get state() {
      return a >>> 0;
    },
    next,
    int(maxExclusive: number): number {
      if (maxExclusive <= 1) return 0;
      return Math.floor(next() * maxExclusive);
    },
    pickWeighted<T>(items: ReadonlyArray<{ value: T; weight: number }>): T {
      const usable = items.filter((item) => item.weight > 0);
      if (usable.length === 0) throw new Error('pickWeighted: no item with positive weight');
      const total = usable.reduce((sum, item) => sum + item.weight, 0);
      let roll = next() * total;
      for (const item of usable) {
        roll -= item.weight;
        if (roll < 0) return item.value;
      }
      return usable[usable.length - 1]!.value;
    },
  };
}
