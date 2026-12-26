import { resolveProbabilities } from './config';
import { createRng } from './rng';
import { createInningsState, teamById } from './rules';
import type { EngineEvent, EngineTeam, MatchEngineConfig, MatchState, TossInfo } from './types';

function validateTeams(teams: [EngineTeam, EngineTeam]): void {
  const [home, away] = teams;
  if (home.id === away.id) throw new Error('A match needs two different teams');
  const allIds = new Set<string>();
  for (const team of [home, away]) {
    if (team.players.length < 2) throw new Error(`Team ${team.shortName} needs at least 2 players`);
    for (const player of team.players) {
      if (allIds.has(player.id)) throw new Error(`Player ${player.id} is assigned to both teams`);
      allIds.add(player.id);
    }
  }
}

/**
 * Create the initial state of a match cycle: resolves the toss, sets up the
 * first innings and returns a state that can be stepped delivery by delivery.
 */
export function createInitialMatchState(config: MatchEngineConfig): MatchState {
  validateTeams(config.teams);
  const [home, away] = config.teams;
  const format = { ...config.format };
  if (format.oversPerInnings < 1) throw new Error('oversPerInnings must be at least 1');
  if (format.maxOversPerBowler < 1) throw new Error('maxOversPerBowler must be at least 1');

  const rng = createRng(config.seed);
  let toss: TossInfo;
  if (config.toss) {
    if (config.toss.winnerTeamId !== home.id && config.toss.winnerTeamId !== away.id) {
      throw new Error('Toss winner must be one of the two teams');
    }
    toss = { ...config.toss };
  } else {
    const winner = rng.next() < 0.5 ? home : away;
    const decision = rng.next() < 0.55 ? 'BOWL' : 'BAT';
    toss = { winnerTeamId: winner.id, decision };
  }

  // Every innings must be completable within the per-bowler over limits.
  const maxBalls = format.maxOversPerBowler * 6;
  for (const team of config.teams) {
    const eligibleBowlers = team.players.filter((p) => p.role === 'BOWLER' || p.role === 'ALL_ROUNDER').length;
    if (eligibleBowlers * maxBalls < format.oversPerInnings * 6) {
      throw new Error(
        `Team ${team.shortName} needs at least ${Math.ceil(format.oversPerInnings / format.maxOversPerBowler)} eligible bowlers for ${format.oversPerInnings} overs`,
      );
    }
  }

  const startedAt = config.startedAt ?? new Date().toISOString();
  const tossWinner = toss.winnerTeamId === home.id ? home : away;
  const otherTeam = toss.winnerTeamId === home.id ? away : home;
  const battingFirst = toss.decision === 'BAT' ? tossWinner : otherTeam;
  const bowlingFirst = battingFirst.id === home.id ? away : home;

  const state: MatchState = {
    matchId: config.matchId,
    cycleId: config.cycleId,
    cycleNumber: config.cycleNumber,
    format,
    teams: [
      { ...home, players: home.players.map((p) => ({ ...p })) },
      { ...away, players: away.players.map((p) => ({ ...p })) },
    ],
    toss,
    status: 'LIVE',
    currentInningsIndex: 0,
    innings: [],
    result: null,
    rngState: rng.state,
    probabilities: resolveProbabilities(config.probabilities),
    startedAt,
    completedAt: null,
  };

  state.innings.push(
    createInningsState(state, {
      number: 1,
      battingTeamId: battingFirst.id,
      bowlingTeamId: bowlingFirst.id,
      target: null,
      nowIso: startedAt,
    }),
  );

  return state;
}

/** Events emitted when a cycle is created (cycle start, toss, start of innings 1). */
export function buildCycleStartEvents(state: MatchState): EngineEvent[] {
  const tossWinner = teamById(state, state.toss.winnerTeamId);
  const first = state.innings[0];
  if (!first) return [];
  const battingTeam = teamById(state, first.battingTeamId);
  const bowlingTeam = teamById(state, first.bowlingTeamId);
  const striker = battingTeam.players[0]?.name ?? '';
  const nonStriker = battingTeam.players[1]?.name ?? '';
  const bowler = bowlingTeam.players.find((p) => p.id === first.bowlerId)?.name ?? '';

  return [
    {
      type: 'CYCLE_STARTED',
      title: `Match ${state.cycleNumber}: ${battingTeam.shortName} vs ${bowlingTeam.shortName}`,
      description: `${battingTeam.name} and ${bowlingTeam.name} begin match ${state.cycleNumber} of this simulated series.`,
      inningsNumber: null,
      playerId: null,
      volume: 0,
      data: { cycleNumber: state.cycleNumber },
    },
    {
      type: 'TOSS',
      title: `${tossWinner.name} won the toss`,
      description: `${tossWinner.name} chose to ${state.toss.decision === 'BAT' ? 'bat' : 'bowl'} first.`,
      inningsNumber: null,
      playerId: null,
      volume: 0,
      data: { winnerTeamId: state.toss.winnerTeamId, decision: state.toss.decision },
    },
    {
      type: 'INNINGS_STARTED',
      title: `${battingTeam.name} batting`,
      description: `${striker} and ${nonStriker} open the innings. ${bowler} takes the new ball.`,
      inningsNumber: 1,
      playerId: null,
      volume: 0,
      data: { battingTeamId: battingTeam.id, bowlingTeamId: bowlingTeam.id },
    },
  ];
}
