import { DomainError, prisma } from '@krikbuzz/database';
import type { Prisma } from '@prisma/client';
import type { PlayerDto, TeamDetailDto, TeamListItemDto } from '@krikbuzz/contracts';
import { mapMatchRowToList } from '../matches/matches.service';
import { toPlayerDto, toTeamDto } from '../matches/match.mapper';

async function winRecords(): Promise<Map<string, { matchesPlayed: number; wins: number }>> {
  const completed = await prisma.match.findMany({
    where: { status: 'COMPLETED' },
    select: { homeTeamId: true, awayTeamId: true, winnerTeamId: true },
  });
  const records = new Map<string, { matchesPlayed: number; wins: number }>();
  for (const match of completed) {
    for (const teamId of [match.homeTeamId, match.awayTeamId]) {
      const record = records.get(teamId) ?? { matchesPlayed: 0, wins: 0 };
      record.matchesPlayed += 1;
      if (match.winnerTeamId === teamId) record.wins += 1;
      records.set(teamId, record);
    }
  }
  return records;
}

/** Public team list with squad size and simulated win record derived from completed matches. */
export async function listTeams(): Promise<{ teams: TeamListItemDto[] }> {
  const [teams, records] = await Promise.all([
    prisma.team.findMany({
      include: {
        players: {
          orderBy: [{ squadOrder: 'asc' }, { fullName: 'asc' }],
          select: { id: true, fullName: true, role: true },
        },
      },
      orderBy: { name: 'asc' },
    }),
    winRecords(),
  ]);

  return {
    teams: teams.map((team) => {
      const record = records.get(team.id) ?? { matchesPlayed: 0, wins: 0 };
      const captain = team.players.find((p) => p.role === 'BATTER') ?? team.players[0];
      return {
        ...toTeamDto(team),
        playerCount: team.players.length,
        captainName: captain?.fullName ?? null,
        matchesPlayed: record.matchesPlayed,
        wins: record.wins,
      };
    }),
  };
}

function teamLookup(identifier: string): Prisma.TeamWhereInput {
  return { OR: [{ id: identifier }, { slug: identifier }] };
}

/** Team profile, roster and recent fixtures. */
export async function getTeamDetail(identifier: string): Promise<TeamDetailDto> {
  const team = await prisma.team.findFirst({
    where: teamLookup(identifier),
    include: { players: { orderBy: [{ squadOrder: 'asc' }, { fullName: 'asc' }] } },
  });
  if (!team) throw new DomainError('TEAM_NOT_FOUND', `Team "${identifier}" was not found`, 404);

  const [records, matches] = await Promise.all([
    winRecords(),
    prisma.match.findMany({
      where: { OR: [{ homeTeamId: team.id }, { awayTeamId: team.id }] },
      include: {
        homeTeam: true,
        awayTeam: true,
        currentCycle: { select: { id: true, cycleNumber: true, status: true } },
        innings: { orderBy: { inningsNumber: 'asc' } },
      },
      orderBy: { scheduledStart: 'desc' },
      take: 6,
    }),
  ]);
  const record = records.get(team.id) ?? { matchesPlayed: 0, wins: 0 };
  const captain = team.players.find((p) => p.role === 'BATTER') ?? team.players[0];
  return {
    ...toTeamDto(team),
    playerCount: team.players.length,
    captainName: captain?.fullName ?? null,
    matchesPlayed: record.matchesPlayed,
    wins: record.wins,
    players: team.players.map((player) => toPlayerDto(player, team)),
    recentMatches: matches.map(mapMatchRowToList),
  };
}

/** Roster for a team. */
export async function getTeamPlayers(
  identifier: string,
): Promise<{ teamId: string; teamName: string; players: PlayerDto[] }> {
  const team = await prisma.team.findFirst({
    where: teamLookup(identifier),
    include: { players: { orderBy: [{ squadOrder: 'asc' }, { fullName: 'asc' }] } },
  });
  if (!team) throw new DomainError('TEAM_NOT_FOUND', `Team "${identifier}" was not found`, 404);
  return {
    teamId: team.id,
    teamName: team.name,
    players: team.players.map((player) => toPlayerDto(player, team)),
  };
}
