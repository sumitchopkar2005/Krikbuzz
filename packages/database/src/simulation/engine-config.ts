import type { Player, PlayerRole, Team } from '@prisma/client';
import type { EnginePlayer, EngineTeam } from '@krikbuzz/cricket-engine';

export function toEnginePlayer(player: Player): EnginePlayer {
  return {
    id: player.id,
    name: player.fullName,
    role: player.role,
    battingStyle: player.battingStyle,
    bowlingStyle: player.bowlingStyle,
  };
}

export interface SelectedPlayer {
  player: Player;
  battingOrder: number;
  isCaptain: boolean;
  isWicketkeeper: boolean;
}

export interface SelectedXI {
  players: SelectedPlayer[];
  engineTeam: EngineTeam;
}

/**
 * Deterministically pick a balanced T20 playing XI from a squad:
 * 4 batters, 1 wicketkeeper, 2 all-rounders and 4 bowlers, listed in batting order.
 * Remaining slots (for unusual admin-created squads) are filled from the squad order.
 */
export function selectPlayingXI(team: Team & { players: Player[] }, requiredBowlers: number): SelectedXI {
  const ordered = [...team.players].sort(
    (a, b) => a.squadOrder - b.squadOrder || a.createdAt.getTime() - b.createdAt.getTime(),
  );
  const byRole = (role: PlayerRole) => ordered.filter((p) => p.role === role);
  const batters = byRole('BATTER');
  const keepers = byRole('WICKETKEEPER');
  const allRounders = byRole('ALL_ROUNDER');
  const bowlers = byRole('BOWLER');

  const xi: Player[] = [];
  xi.push(...batters.slice(0, 4), ...keepers.slice(0, 1), ...allRounders.slice(0, 2), ...bowlers.slice(0, 4));
  if (xi.length < 11) {
    for (const player of ordered) {
      if (xi.length >= 11) break;
      if (!xi.some((p) => p.id === player.id)) xi.push(player);
    }
  }
  if (xi.length < 11) {
    throw new Error(`Team ${team.shortName} needs at least 11 players to field a full XI (has ${xi.length})`);
  }
  const xiIds = new Set(xi.map((p) => p.id));
  const eligibleBowlers = ordered.filter(
    (p) => xiIds.has(p.id) && (p.role === 'BOWLER' || p.role === 'ALL_ROUNDER'),
  ).length;
  if (eligibleBowlers < requiredBowlers) {
    throw new Error(
      `Team ${team.shortName} needs at least ${requiredBowlers} bowlers or all-rounders in its XI (has ${eligibleBowlers})`,
    );
  }

  return {
    players: xi.map((player, index) => ({
      player,
      battingOrder: index + 1,
      isCaptain: index === 0,
      isWicketkeeper: player.role === 'WICKETKEEPER',
    })),
    engineTeam: {
      id: team.id,
      name: team.name,
      shortName: team.shortName,
      players: xi.map(toEnginePlayer),
    },
  };
}
