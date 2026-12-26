import { formatOvers, type DismissalType, type ExtraType } from '@krikbuzz/shared';
import type { PartnershipState } from './types';

/**
 * Independent scorecard reconstruction from persisted deliveries.
 *
 * The live match uses incremental aggregates written transactionally with each
 * ball. This module rebuilds the same numbers from the raw delivery history so
 * tests (and future replay/audit tooling) can reconcile the two independently.
 */
export interface DerivedBallInput {
  seq: number;
  inningsNumber: number;
  over: number;
  ballInOver: number;
  legalBall: boolean;
  batterId: string;
  nonStrikerId?: string | null;
  bowlerId: string;
  batRuns: number;
  extraRuns: number;
  extraType: ExtraType | null;
  totalRuns: number;
  isWicket: boolean;
  dismissalType: DismissalType | null;
  dismissedPlayerId: string | null;
  scoreRuns: number;
  scoreWickets: number;
  scoreOvers: string;
}

export interface DerivedBatting {
  playerId: string;
  runs: number;
  balls: number;
  fours: number;
  sixes: number;
  out: boolean;
  dismissalType: DismissalType | null;
  dismissedByBowlerId: string | null;
}

export interface DerivedBowling {
  playerId: string;
  legalBalls: number;
  runsConceded: number;
  wickets: number;
  maidens: number;
  wides: number;
  noBalls: number;
}

export interface DerivedFallOfWicket {
  wicketNumber: number;
  runs: number;
  legalBalls: number;
  overs: string;
  batterId: string;
  batterRuns: number;
  dismissalType: DismissalType;
}

export interface DerivedInnings {
  number: number;
  totalRuns: number;
  wickets: number;
  legalBalls: number;
  extras: { wides: number; noBalls: number; byes: number; legByes: number };
  batting: DerivedBatting[];
  bowling: DerivedBowling[];
  fallOfWickets: DerivedFallOfWicket[];
  partnerships: PartnershipState[];
  dotBalls: number;
  boundaryFours: number;
  boundarySixes: number;
}

/** Runs conceded by the bowler for one delivery (byes and leg byes are exempt). */
export function bowlerRunsCharged(
  ball: Pick<DerivedBallInput, 'batRuns' | 'extraRuns' | 'extraType' | 'totalRuns'>,
): number {
  if (ball.extraType === 'WIDE') return ball.totalRuns;
  if (ball.extraType === 'NO_BALL') return ball.extraRuns + ball.batRuns;
  if (ball.extraType === 'BYE' || ball.extraType === 'LEG_BYE') return 0;
  return ball.batRuns;
}

/** Derive one innings from deliveries (any innings numbers are ignored except `inningsNumber`). */
export function deriveInningsFromBalls(balls: ReadonlyArray<DerivedBallInput>, inningsNumber: number): DerivedInnings {
  const ordered = balls.filter((b) => b.inningsNumber === inningsNumber).sort((a, b) => a.seq - b.seq);

  const batting = new Map<string, DerivedBatting>();
  const bowling = new Map<string, DerivedBowling>();
  const overCharged = new Map<string, { legalBalls: number; runs: number; bowlerId: string }>();
  const partnerships: PartnershipState[] = [];
  const fallOfWickets: DerivedFallOfWicket[] = [];

  const extras = { wides: 0, noBalls: 0, byes: 0, legByes: 0 };
  let totalRuns = 0;
  let wickets = 0;
  let legalBalls = 0;
  let dotBalls = 0;
  let boundaryFours = 0;
  let boundarySixes = 0;
  let currentPartnership: PartnershipState | null = null;

  const ensureBatter = (playerId: string): DerivedBatting => {
    let record = batting.get(playerId);
    if (!record) {
      record = {
        playerId,
        runs: 0,
        balls: 0,
        fours: 0,
        sixes: 0,
        out: false,
        dismissalType: null,
        dismissedByBowlerId: null,
      };
      batting.set(playerId, record);
    }
    return record;
  };

  const ensureBowler = (playerId: string): DerivedBowling => {
    let record = bowling.get(playerId);
    if (!record) {
      record = { playerId, legalBalls: 0, runsConceded: 0, wickets: 0, maidens: 0, wides: 0, noBalls: 0 };
      bowling.set(playerId, record);
    }
    return record;
  };

  for (const ball of ordered) {
    const striker = ensureBatter(ball.batterId);
    if (ball.nonStrikerId) ensureBatter(ball.nonStrikerId);
    const bowler = ensureBowler(ball.bowlerId);

    if (!currentPartnership) {
      currentPartnership = {
        wicketNumber: wickets,
        batter1Id: ball.batterId,
        batter2Id: ball.nonStrikerId ?? '',
        runs: 0,
        balls: 0,
        unbroken: true,
        startScore: totalRuns,
      };
      partnerships.push(currentPartnership);
    }

    // Batter statistics: wides are not balls faced; no-balls are.
    if (ball.legalBall || ball.extraType === 'NO_BALL') striker.balls += 1;
    striker.runs += ball.batRuns;
    if (ball.batRuns === 4) {
      striker.fours += 1;
      boundaryFours += 1;
    }
    if (ball.batRuns === 6) {
      striker.sixes += 1;
      boundarySixes += 1;
    }

    // Extras and totals.
    if (ball.extraType === 'WIDE') extras.wides += ball.extraRuns;
    else if (ball.extraType === 'NO_BALL') extras.noBalls += 1;
    else if (ball.extraType === 'BYE') extras.byes += ball.extraRuns;
    else if (ball.extraType === 'LEG_BYE') extras.legByes += ball.extraRuns;
    totalRuns += ball.totalRuns;
    if (ball.legalBall) legalBalls += 1;
    if (ball.legalBall && ball.totalRuns === 0) dotBalls += 1;

    // Bowling statistics.
    const charged = bowlerRunsCharged(ball);
    if (ball.legalBall) bowler.legalBalls += 1;
    bowler.runsConceded += charged;
    if (ball.extraType === 'WIDE') bowler.wides += 1;
    if (ball.extraType === 'NO_BALL') bowler.noBalls += 1;
    if (ball.isWicket && ball.dismissalType !== 'RUN_OUT') bowler.wickets += 1;

    // Over-level tracking for maidens.
    const overKey = `${ball.over}:${ball.bowlerId}`;
    const overEntry = overCharged.get(overKey) ?? { legalBalls: 0, runs: 0, bowlerId: ball.bowlerId };
    if (ball.legalBall) overEntry.legalBalls += 1;
    overEntry.runs += charged;
    overCharged.set(overKey, overEntry);

    // Partnership.
    currentPartnership.runs += ball.totalRuns;
    if (ball.legalBall) currentPartnership.balls += 1;

    // Wicket.
    if (ball.isWicket) {
      const dismissedId =
        ball.dismissedPlayerId ??
        (ball.dismissalType === 'RUN_OUT' ? (ball.nonStrikerId ?? ball.batterId) : ball.batterId);
      const dismissed = ensureBatter(dismissedId);
      dismissed.out = true;
      dismissed.dismissalType = ball.dismissalType ?? null;
      dismissed.dismissedByBowlerId = ball.dismissalType === 'RUN_OUT' ? null : ball.bowlerId;
      wickets += 1;
      currentPartnership.unbroken = false;
      fallOfWickets.push({
        wicketNumber: wickets,
        runs: ball.scoreRuns,
        legalBalls,
        overs: formatOvers(legalBalls),
        batterId: dismissedId,
        batterRuns: dismissed.runs,
        dismissalType: ball.dismissalType ?? 'BOWLED',
      });
      currentPartnership = null;
    }
  }

  for (const entry of overCharged.values()) {
    if (entry.legalBalls === 6 && entry.runs === 0) {
      const bowler = bowling.get(entry.bowlerId);
      if (bowler) bowler.maidens += 1;
    }
  }

  return {
    number: inningsNumber,
    totalRuns,
    wickets,
    legalBalls,
    extras,
    batting: [...batting.values()],
    bowling: [...bowling.values()],
    fallOfWickets,
    partnerships,
    dotBalls,
    boundaryFours,
    boundarySixes,
  };
}
