import { formatOvers, type BallEventType, type DismissalType, type ExtraType } from '@krikbuzz/shared';
import type {
  BattingState,
  BowlingState,
  DeliveryPlan,
  EngineBall,
  EngineEvent,
  EngineTeam,
  FallOfWicket,
  FormatConfig,
  InningsEndReason,
  InningsState,
  MatchResult,
  MatchState,
} from './types';

export function teamById(state: MatchState, teamId: string): EngineTeam {
  const team = state.teams.find((t) => t.id === teamId);
  if (!team) throw new Error(`Unknown team ${teamId} in match ${state.matchId}`);
  return team;
}

export function playerNameOf(team: EngineTeam, playerId: string | null | undefined): string {
  if (!playerId) return '';
  return team.players.find((p) => p.id === playerId)?.name ?? playerId;
}

/** Human readable dismissal, e.g. "c Rao b Khan", "b Khan", "run out (Rao)". */
export function buildDismissalText(
  type: DismissalType,
  bowlerName: string | null | undefined,
  fielderName: string | null | undefined,
): string {
  switch (type) {
    case 'BOWLED':
      return `b ${bowlerName ?? 'bowler'}`;
    case 'LBW':
      return `lbw b ${bowlerName ?? 'bowler'}`;
    case 'CAUGHT':
      if (fielderName && bowlerName && fielderName === bowlerName) return `c & b ${bowlerName}`;
      return `c ${fielderName ?? 'fielder'} b ${bowlerName ?? 'bowler'}`;
    case 'STUMPED':
      return `st ${fielderName ?? 'keeper'} b ${bowlerName ?? 'bowler'}`;
    case 'RUN_OUT':
      return `run out (${fielderName ?? 'fielder'})`;
    default:
      return 'out';
  }
}

export function ensureBowler(innings: InningsState, playerId: string): BowlingState {
  const existing = innings.bowling[playerId];
  if (existing) return existing;
  const created: BowlingState = {
    playerId,
    legalBalls: 0,
    runsConceded: 0,
    wickets: 0,
    maidens: 0,
    wides: 0,
    noBalls: 0,
    currentOverRuns: 0,
    currentOverLegalBalls: 0,
  };
  innings.bowling[playerId] = created;
  return created;
}

/**
 * Deterministic bowler rotation. Only BOWLER and ALL_ROUNDER players are
 * eligible. A bowler cannot bowl two consecutive overs and cannot exceed the
 * format's per-bowler over limit while other eligible bowlers have overs left.
 */
export function selectNextBowler(format: FormatConfig, innings: InningsState, bowlingTeam: EngineTeam): string {
  const maxBalls = format.maxOversPerBowler * 6;
  const eligible = bowlingTeam.players.filter((p) => p.role === 'BOWLER' || p.role === 'ALL_ROUNDER');
  if (eligible.length === 0) {
    throw new Error(`Team ${bowlingTeam.shortName} has no eligible bowlers`);
  }
  const ballsOf = (id: string) => innings.bowling[id]?.legalBalls ?? 0;
  const withOversLeft = eligible.filter((p) => ballsOf(p.id) < maxBalls);
  if (withOversLeft.length === 0) {
    throw new Error(`No bowler in ${bowlingTeam.shortName} has overs remaining`);
  }
  let candidates = withOversLeft.filter((p) => p.id !== innings.lastOverBowlerId && p.id !== innings.bowlerId);
  if (candidates.length === 0) candidates = withOversLeft.filter((p) => p.id !== innings.lastOverBowlerId);
  if (candidates.length === 0) candidates = withOversLeft;

  const minBalls = Math.min(...candidates.map((p) => ballsOf(p.id)));
  const tied = candidates.filter((p) => ballsOf(p.id) === minBalls);
  const overIndex = Math.floor(innings.legalBalls / 6);
  const idx = (overIndex + innings.fallOfWickets.length + innings.number) % tied.length;
  return tied[idx]!.id;
}

export interface CreateInningsParams {
  number: 1 | 2;
  battingTeamId: string;
  bowlingTeamId: string;
  target: number | null;
  nowIso: string;
}

/** Create an empty innings with openers at the crease and an opening bowler. */
export function createInningsState(state: MatchState, params: CreateInningsParams): InningsState {
  const battingTeam = teamById(state, params.battingTeamId);
  const bowlingTeam = teamById(state, params.bowlingTeamId);
  if (battingTeam.players.length < 2) {
    throw new Error(`Team ${battingTeam.shortName} needs at least two batters`);
  }

  const batting: Record<string, BattingState> = {};
  battingTeam.players.forEach((player, index) => {
    batting[player.id] = {
      playerId: player.id,
      runs: 0,
      balls: 0,
      fours: 0,
      sixes: 0,
      status: index < 2 ? 'NOT_OUT' : 'YET_TO_BAT',
      dismissalType: null,
      dismissedByBowlerId: null,
      fielderId: null,
      battingPosition: index + 1,
    };
  });

  const strikerId = battingTeam.players[0]!.id;
  const nonStrikerId = battingTeam.players[1]!.id;

  const innings: InningsState = {
    number: params.number,
    battingTeamId: params.battingTeamId,
    bowlingTeamId: params.bowlingTeamId,
    target: params.target,
    status: 'IN_PROGRESS',
    endReason: null,
    totalRuns: 0,
    wickets: 0,
    legalBalls: 0,
    extras: { wides: 0, noBalls: 0, byes: 0, legByes: 0 },
    batting,
    bowling: {},
    strikerId,
    nonStrikerId,
    bowlerId: null,
    nextBatterIndex: 2,
    freeHit: false,
    partnerships: [
      {
        wicketNumber: 0,
        batter1Id: strikerId,
        batter2Id: nonStrikerId,
        runs: 0,
        balls: 0,
        unbroken: true,
        startScore: 0,
      },
    ],
    fallOfWickets: [],
    lastOverBowlerId: null,
    startedAt: params.nowIso,
    completedAt: null,
  };

  innings.bowlerId = selectNextBowler(state.format, innings, bowlingTeam);
  ensureBowler(innings, innings.bowlerId);
  return innings;
}

function pickFielder(
  bowlingTeam: EngineTeam,
  bowlerId: string,
  dismissalType: DismissalType,
  innings: InningsState,
): string | null {
  const players = bowlingTeam.players;
  if (dismissalType === 'BOWLED' || dismissalType === 'LBW') return null;
  const keeper = players.find((p) => p.role === 'WICKETKEEPER');
  if (dismissalType === 'STUMPED') {
    if (keeper) return keeper.id;
    const fallback = players.find((p) => p.id !== bowlerId) ?? players[0];
    return fallback ? fallback.id : null;
  }
  const pool = players.filter((p) => p.id !== bowlerId);
  const source = pool.length > 0 ? pool : players;
  const seed = innings.legalBalls + innings.wickets * 3 + (dismissalType === 'RUN_OUT' ? 2 : 0);
  const picked = source[seed % source.length];
  return picked ? picked.id : null;
}

function eventTypeFor(isWicket: boolean, extraType: ExtraType | null, batRuns: number): BallEventType {
  if (isWicket) return 'WICKET';
  if (extraType === 'WIDE') return 'WIDE';
  if (extraType === 'NO_BALL') return 'NO_BALL';
  if (extraType === 'BYE') return 'BYE';
  if (extraType === 'LEG_BYE') return 'LEG_BYE';
  switch (batRuns) {
    case 0:
      return 'DOT';
    case 1:
      return 'SINGLE';
    case 2:
      return 'TWO';
    case 3:
      return 'THREE';
    case 4:
      return 'FOUR';
    case 6:
      return 'SIX';
    default:
      return 'DOT';
  }
}

export interface ApplyResult {
  state: MatchState;
  ball: EngineBall;
  events: EngineEvent[];
}

/**
 * Apply one delivery to the match state according to cricket rules.
 * Pure and deterministic: the same previous state and plan always give the
 * same next state.
 */
export function applyDelivery(prev: MatchState, plan: DeliveryPlan, nowIso: string): ApplyResult {
  if (prev.status !== 'LIVE') {
    throw new Error(`Cannot apply a delivery while match status is ${prev.status}`);
  }
  const state: MatchState = structuredClone(prev);
  const innings = state.innings[state.currentInningsIndex];
  if (!innings || innings.status !== 'IN_PROGRESS') {
    throw new Error('No innings is in progress');
  }
  const battingTeam = teamById(state, innings.battingTeamId);
  const bowlingTeam = teamById(state, innings.bowlingTeamId);
  const players = battingTeam.players;
  const maxWickets = players.length - 1;
  const maxLegalBalls = state.format.oversPerInnings * 6;

  const strikerId = innings.strikerId;
  const nonStrikerId = innings.nonStrikerId;
  const bowlerId = innings.bowlerId;
  if (!strikerId || !nonStrikerId || !bowlerId) {
    throw new Error('Innings is missing striker, non-striker or bowler');
  }
  const striker = innings.batting[strikerId];
  if (!striker) throw new Error(`Striker ${strikerId} is not in the batting order`);
  const bowler = ensureBowler(innings, bowlerId);

  const strikerName = playerNameOf(battingTeam, strikerId);
  const nonStrikerName = playerNameOf(battingTeam, nonStrikerId);
  const bowlerName = playerNameOf(bowlingTeam, bowlerId);

  const over = Math.floor(innings.legalBalls / 6) + 1;
  const ballInOver = (innings.legalBalls % 6) + 1;
  const wasFreeHit = innings.freeHit;

  // On a free hit only a run out can dismiss the batter.
  const effectivePlan: DeliveryPlan = wasFreeHit && plan.kind === 'WICKET' ? { kind: 'RUNS', batRuns: 0 } : plan;

  let legalBall = true;
  let batRuns = 0;
  let extraRuns = 0;
  let extraType: ExtraType | null = null;
  let isWicket = false;
  let dismissalType: DismissalType | null = null;
  let dismissedPlayerId: string | null = null;
  let fielderId: string | null = null;
  let freeHitNext = false;

  switch (effectivePlan.kind) {
    case 'WIDE':
      legalBall = false;
      extraType = 'WIDE';
      extraRuns = Math.max(1, Math.floor(effectivePlan.runs));
      break;
    case 'NO_BALL':
      legalBall = false;
      extraType = 'NO_BALL';
      extraRuns = 1;
      batRuns = Math.max(0, Math.floor(effectivePlan.batRuns));
      freeHitNext = true;
      break;
    case 'BYE':
      extraType = 'BYE';
      extraRuns = Math.max(1, Math.floor(effectivePlan.runs));
      break;
    case 'LEG_BYE':
      extraType = 'LEG_BYE';
      extraRuns = Math.max(1, Math.floor(effectivePlan.runs));
      break;
    case 'RUNS':
      batRuns = Math.max(0, Math.floor(effectivePlan.batRuns));
      break;
    case 'WICKET':
      isWicket = true;
      dismissalType = effectivePlan.dismissalType;
      break;
    case 'RUN_OUT':
      isWicket = true;
      dismissalType = 'RUN_OUT';
      dismissedPlayerId = effectivePlan.dismissedEnd === 'NON_STRIKER' ? nonStrikerId : strikerId;
      break;
  }
  const totalRuns = batRuns + extraRuns;

  if (isWicket && dismissalType) {
    if (dismissalType !== 'RUN_OUT') dismissedPlayerId = strikerId;
    if (!dismissedPlayerId) dismissedPlayerId = strikerId;
    fielderId = pickFielder(bowlingTeam, bowlerId, dismissalType, innings);
  }

  const eventType = eventTypeFor(isWicket, extraType, batRuns);
  const events: EngineEvent[] = [];

  // Batting statistics: wides do not count as a ball faced; no-balls do.
  const batterFaced = legalBall || extraType === 'NO_BALL';
  if (batterFaced) striker.balls += 1;
  const previousRuns = striker.runs;
  if (batRuns > 0) {
    striker.runs += batRuns;
    if (batRuns === 4) striker.fours += 1;
    if (batRuns === 6) striker.sixes += 1;
  }

  // Extras and team total.
  if (extraType === 'WIDE') innings.extras.wides += extraRuns;
  else if (extraType === 'NO_BALL') innings.extras.noBalls += 1;
  else if (extraType === 'BYE') innings.extras.byes += extraRuns;
  else if (extraType === 'LEG_BYE') innings.extras.legByes += extraRuns;
  innings.totalRuns += totalRuns;
  if (legalBall) innings.legalBalls += 1;

  // Bowling statistics. Byes and leg byes are not charged to the bowler.
  let chargedToBowler = batRuns;
  if (extraType === 'WIDE') chargedToBowler = totalRuns;
  else if (extraType === 'NO_BALL') chargedToBowler = extraRuns + batRuns;
  else if (extraType === 'BYE' || extraType === 'LEG_BYE') chargedToBowler = 0;
  if (legalBall) {
    bowler.legalBalls += 1;
    bowler.currentOverLegalBalls += 1;
  }
  bowler.runsConceded += chargedToBowler;
  bowler.currentOverRuns += chargedToBowler;
  if (extraType === 'WIDE') bowler.wides += 1;
  if (extraType === 'NO_BALL') bowler.noBalls += 1;
  if (isWicket && dismissalType !== 'RUN_OUT') bowler.wickets += 1;

  // Strike rotation: batters cross on odd runs (off the bat, byes or leg byes).
  // Simplifications: a wide never rotates strike (penalty only), a no-ball rotates on odd bat runs,
  // and run outs never rotate strike. End-of-over rotation is applied separately below.
  const battersCrossed =
    ((effectivePlan.kind === 'RUNS' || effectivePlan.kind === 'BYE' || effectivePlan.kind === 'LEG_BYE') &&
      totalRuns % 2 === 1) ||
    (effectivePlan.kind === 'NO_BALL' && batRuns % 2 === 1);
  if (battersCrossed && innings.strikerId && innings.nonStrikerId) {
    const crossedStriker = innings.strikerId;
    innings.strikerId = innings.nonStrikerId;
    innings.nonStrikerId = crossedStriker;
  }

  // Current partnership accumulates all runs scored while the pair is together.
  const currentPartnership = innings.partnerships[innings.partnerships.length - 1] ?? null;
  if (currentPartnership) {
    currentPartnership.runs += totalRuns;
    if (legalBall) currentPartnership.balls += 1;
  }

  // Boundary and milestone events.
  if (batRuns > 0) {
    if (batRuns === 4) {
      events.push({
        type: 'BOUNDARY_FOUR',
        title: `FOUR — ${strikerName}`,
        description: `${strikerName} finds the boundary. ${battingTeam.shortName} ${innings.totalRuns}/${innings.wickets} after ${formatOvers(innings.legalBalls)}.`,
        inningsNumber: innings.number,
        playerId: strikerId,
        volume: 1,
      });
    }
    if (batRuns === 6) {
      events.push({
        type: 'BOUNDARY_SIX',
        title: `SIX — ${strikerName}`,
        description: `${strikerName} clears the ropes. ${battingTeam.shortName} ${innings.totalRuns}/${innings.wickets} after ${formatOvers(innings.legalBalls)}.`,
        inningsNumber: innings.number,
        playerId: strikerId,
        volume: 2,
      });
    }
    if (previousRuns < 50 && striker.runs >= 50) {
      events.push({
        type: 'MILESTONE',
        title: `Fifty for ${strikerName}`,
        description: `${strikerName} reaches ${striker.runs >= 100 ? 'three figures' : 'fifty'} off ${striker.balls} balls.`,
        inningsNumber: innings.number,
        playerId: strikerId,
        volume: 1,
      });
    }
    if (previousRuns < 100 && striker.runs >= 100) {
      events.push({
        type: 'MILESTONE',
        title: `Century for ${strikerName}`,
        description: `${strikerName} reaches 100 off ${striker.balls} balls.`,
        inningsNumber: innings.number,
        playerId: strikerId,
        volume: 2,
      });
    }
  }

  // Wicket bookkeeping.
  if (isWicket && dismissalType && dismissedPlayerId) {
    const dismissed = innings.batting[dismissedPlayerId];
    if (!dismissed) throw new Error(`Dismissed batter ${dismissedPlayerId} is not in the batting order`);
    const dismissedName = playerNameOf(battingTeam, dismissedPlayerId);
    const fielderName = fielderId ? playerNameOf(bowlingTeam, fielderId) : null;
    const dismissalText = buildDismissalText(dismissalType, bowlerName, fielderName);

    dismissed.status = 'OUT';
    dismissed.dismissalType = dismissalType;
    dismissed.dismissedByBowlerId = dismissalType === 'RUN_OUT' ? null : bowlerId;
    dismissed.fielderId = fielderId;
    innings.wickets += 1;

    const fow: FallOfWicket = {
      wicketNumber: innings.wickets,
      runs: innings.totalRuns,
      legalBalls: innings.legalBalls,
      overs: formatOvers(innings.legalBalls),
      batterId: dismissedPlayerId,
      batterRuns: dismissed.runs,
      dismissalType,
    };
    innings.fallOfWickets.push(fow);
    if (currentPartnership) currentPartnership.unbroken = false;

    events.push({
      type: 'WICKET',
      title: `Wicket — ${dismissedName} ${dismissalText}`,
      description: `${dismissedName} ${dismissalText} for ${dismissed.runs} off ${dismissed.balls}. ${battingTeam.shortName} ${innings.totalRuns}/${innings.wickets} after ${formatOvers(innings.legalBalls)}.`,
      inningsNumber: innings.number,
      playerId: dismissedPlayerId,
      volume: 2,
      data: { dismissalType, wicketNumber: innings.wickets, score: `${innings.totalRuns}/${innings.wickets}` },
    });
  }

  // Over completion: swap strike and close the bowler's over.
  let overCompleted = false;
  if (legalBall && innings.legalBalls % 6 === 0) {
    overCompleted = true;
    if (bowler.currentOverLegalBalls === 6 && bowler.currentOverRuns === 0) {
      bowler.maidens += 1;
    }
    bowler.currentOverRuns = 0;
    bowler.currentOverLegalBalls = 0;
    innings.lastOverBowlerId = bowlerId;
    if (innings.strikerId && innings.nonStrikerId) {
      const temp = innings.strikerId;
      innings.strikerId = innings.nonStrikerId;
      innings.nonStrikerId = temp;
    }
  }

  // Free hit carries over illegal deliveries; it is cleared by a legal ball.
  if (freeHitNext) innings.freeHit = true;
  else if (legalBall) innings.freeHit = false;

  // Innings completion: target reached (chase) > all out > overs complete.
  let endReason: InningsEndReason | null = null;
  if (innings.number === 2 && innings.target !== null && innings.totalRuns >= innings.target) {
    endReason = 'TARGET_REACHED';
  } else if (innings.wickets >= maxWickets) {
    endReason = 'ALL_OUT';
  } else if (innings.legalBalls >= maxLegalBalls) {
    endReason = 'OVERS_COMPLETE';
  }

  let inningsCompleted = false;
  let matchCompleted = false;

  if (endReason) {
    inningsCompleted = true;
    innings.status = 'COMPLETED';
    innings.endReason = endReason;
    innings.completedAt = nowIso;
    innings.freeHit = false;
    innings.strikerId = null;
    innings.nonStrikerId = null;
    innings.bowlerId = null;

    if (innings.number === 1) {
      state.status = 'INNINGS_BREAK';
      const target = innings.totalRuns + 1;
      events.push({
        type: 'INNINGS_ENDED',
        title: 'Innings break',
        description: `${battingTeam.name} ${endReason === 'ALL_OUT' ? 'were bowled out' : 'finished'} for ${innings.totalRuns} in ${formatOvers(innings.legalBalls)} overs. ${bowlingTeam.name} need ${target} to win.`,
        inningsNumber: 1,
        playerId: null,
        volume: 1,
        data: {
          endReason,
          totalRuns: innings.totalRuns,
          wickets: innings.wickets,
          overs: formatOvers(innings.legalBalls),
          target,
        },
      });
    } else {
      const first = state.innings[0]!;
      const firstTeam = teamById(state, first.battingTeamId);
      const secondTeam = battingTeam;
      const second = innings;
      let result: MatchResult;
      if (second.target !== null && second.totalRuns >= second.target) {
        const wicketsLeft = maxWickets - second.wickets;
        const ballsLeft = Math.max(0, maxLegalBalls - second.legalBalls);
        result = {
          resultType: 'WIN_BY_WICKETS',
          winnerTeamId: second.battingTeamId,
          marginRuns: null,
          marginWickets: wicketsLeft,
          ballsRemaining: ballsLeft,
          summary: `${secondTeam.name} won by ${wicketsLeft} ${wicketsLeft === 1 ? 'wicket' : 'wickets'}${ballsLeft > 0 ? ` (${ballsLeft} ${ballsLeft === 1 ? 'ball' : 'balls'} remaining)` : ''}`,
        };
      } else if (second.target !== null && second.totalRuns === second.target - 1) {
        result = {
          resultType: 'TIE',
          winnerTeamId: null,
          marginRuns: null,
          marginWickets: null,
          ballsRemaining: null,
          summary: 'Match tied',
        };
      } else {
        const margin = second.target !== null ? second.target - 1 - second.totalRuns : 0;
        result = {
          resultType: 'WIN_BY_RUNS',
          winnerTeamId: first.battingTeamId,
          marginRuns: margin,
          marginWickets: null,
          ballsRemaining: null,
          summary: `${firstTeam.name} won by ${margin} ${margin === 1 ? 'run' : 'runs'}`,
        };
      }
      state.status = 'COMPLETED';
      state.result = result;
      state.completedAt = nowIso;
      matchCompleted = true;
      events.push({
        type: 'MATCH_COMPLETED',
        title: result.resultType === 'TIE' ? 'Match tied' : `${teamById(state, result.winnerTeamId!).name} win`,
        description: `${result.summary}. ${firstTeam.shortName} ${first.totalRuns}/${first.wickets}, ${secondTeam.shortName} ${second.totalRuns}/${second.wickets} (${formatOvers(second.legalBalls)}).`,
        inningsNumber: 2,
        playerId: result.winnerTeamId,
        volume: 3,
        data: {
          resultType: result.resultType,
          winnerTeamId: result.winnerTeamId,
          marginRuns: result.marginRuns,
          marginWickets: result.marginWickets,
        },
      });
    }
  } else {
    // Bring in the next batter on a wicket, keeping the surviving batter at the other end.
    if (isWicket && dismissedPlayerId && innings.nextBatterIndex < players.length) {
      const nextBatter = players[innings.nextBatterIndex]!;
      innings.nextBatterIndex += 1;
      const incoming = innings.batting[nextBatter.id];
      if (incoming) incoming.status = 'NOT_OUT';
      if (innings.strikerId === dismissedPlayerId) innings.strikerId = nextBatter.id;
      else if (innings.nonStrikerId === dismissedPlayerId) innings.nonStrikerId = nextBatter.id;
      if (innings.strikerId && innings.nonStrikerId) {
        innings.partnerships.push({
          wicketNumber: innings.wickets,
          batter1Id: innings.strikerId,
          batter2Id: innings.nonStrikerId,
          runs: 0,
          balls: 0,
          unbroken: true,
          startScore: innings.totalRuns,
        });
      }
    }
    // Next bowler after a completed over.
    if (overCompleted) {
      innings.bowlerId = selectNextBowler(state.format, innings, bowlingTeam);
      ensureBowler(innings, innings.bowlerId);
    }
  }

  const ball: EngineBall = {
    inningsNumber: innings.number,
    over,
    ballInOver,
    legalBall,
    batterId: strikerId,
    nonStrikerId,
    bowlerId,
    batRuns,
    extraRuns,
    extraType,
    totalRuns,
    eventType,
    isWicket,
    dismissalType,
    dismissedPlayerId,
    fielderId,
    isFreeHit: wasFreeHit,
    scoreRuns: innings.totalRuns,
    scoreWickets: innings.wickets,
    scoreOvers: formatOvers(innings.legalBalls),
    overCompleted,
    inningsCompleted,
    matchCompleted,
  };

  void nonStrikerName;
  return { state, ball, events };
}
