import { generateDeliveryPlan } from './outcome';
import { createRng } from './rng';
import { applyDelivery, createInningsState, playerNameOf, teamById } from './rules';
import type { EngineEvent, MatchState, StepResult } from './types';

/**
 * Start the second innings from an INNINGS_BREAK state.
 * The chase target is first-innings runs + 1.
 */
export function startSecondInnings(
  prev: MatchState,
  nowIso: string,
): { state: MatchState; events: EngineEvent[]; target: number } {
  const state: MatchState = structuredClone(prev);
  const first = state.innings[0];
  if (!first || first.status !== 'COMPLETED') throw new Error('First innings is not complete');
  if (state.innings.length > 1) throw new Error('Second innings already exists');
  if (state.status !== 'INNINGS_BREAK') throw new Error(`Cannot start the chase from status ${state.status}`);

  const battingTeam = teamById(state, first.bowlingTeamId);
  const bowlingTeam = teamById(state, first.battingTeamId);
  const target = first.totalRuns + 1;
  const second = createInningsState(state, {
    number: 2,
    battingTeamId: battingTeam.id,
    bowlingTeamId: bowlingTeam.id,
    target,
    nowIso,
  });
  state.innings.push(second);
  state.currentInningsIndex = 1;
  state.status = 'LIVE';

  const striker = playerNameOf(battingTeam, second.strikerId);
  const nonStriker = playerNameOf(battingTeam, second.nonStrikerId);
  const bowler = playerNameOf(bowlingTeam, second.bowlerId);
  const events: EngineEvent[] = [
    {
      type: 'INNINGS_STARTED',
      title: `${battingTeam.name} need ${target} to win`,
      description: `${battingTeam.name} chase ${target} from ${state.format.oversPerInnings} overs. ${striker} and ${nonStriker} open; ${bowler} has the ball.`,
      inningsNumber: 2,
      playerId: null,
      volume: 1,
      data: { target, battingTeamId: battingTeam.id, bowlingTeamId: bowlingTeam.id },
    },
  ];
  return { state, events, target };
}

/**
 * Advance the match by exactly one delivery.
 * If the match is at INNINGS_BREAK, the chase starts and its first ball is
 * bowled in the same step so that the delivery cadence never breaks.
 */
export function stepMatch(prev: MatchState, nowIso: string): StepResult {
  if (prev.status === 'COMPLETED') {
    throw new Error('Match cycle is completed; start a new cycle first');
  }
  let working = prev;
  const events: EngineEvent[] = [];

  if (working.status === 'INNINGS_BREAK') {
    const started = startSecondInnings(working, nowIso);
    working = started.state;
    events.push(...started.events);
  }
  if (working.status !== 'LIVE') {
    throw new Error(`Cannot step match from status ${working.status}`);
  }

  const rng = createRng(working.rngState);
  const plan = generateDeliveryPlan(working, rng);
  working = { ...working, rngState: rng.state };
  const applied = applyDelivery(working, plan, nowIso);

  return {
    state: applied.state,
    ball: applied.ball,
    events: [...events, ...applied.events],
    plan,
  };
}
