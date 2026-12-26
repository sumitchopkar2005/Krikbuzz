import type { Innings, Player, Team } from '@prisma/client';
import type { FallOfWicketDto, InningsSummaryDto, PartnershipDto, PlayerDto, TeamDto } from '@krikbuzz/contracts';
import { computeRunRate, formatOvers } from '@krikbuzz/shared';
import { toBallDto } from '@krikbuzz/database';

export { toBallDto };

export function toTeamDto(team: Team): TeamDto {
  return {
    id: team.id,
    slug: team.slug,
    name: team.name,
    shortName: team.shortName,
    primaryColor: team.primaryColor,
    secondaryColor: team.secondaryColor,
    logo: team.logo,
    description: team.description,
    homeVenue: team.homeVenue,
    isSynthetic: team.isSynthetic,
  };
}

export function toTeamBadge(
  team: Team,
): Pick<TeamDto, 'id' | 'name' | 'shortName' | 'primaryColor' | 'secondaryColor' | 'logo'> {
  return {
    id: team.id,
    name: team.name,
    shortName: team.shortName,
    primaryColor: team.primaryColor,
    secondaryColor: team.secondaryColor,
    logo: team.logo,
  };
}

export function toPlayerDto(player: Player, team?: Team | null): PlayerDto {
  return {
    id: player.id,
    teamId: player.teamId,
    ...(team ? { team: toTeamBadge(team) } : {}),
    fullName: player.fullName,
    role: player.role,
    battingStyle: player.battingStyle,
    bowlingStyle: player.bowlingStyle,
    jerseyNumber: player.jerseyNumber,
    imageUrl: player.imageUrl,
  };
}

export function toInningsSummaryDto(innings: Innings): InningsSummaryDto {
  return {
    number: innings.inningsNumber,
    battingTeamId: innings.battingTeamId,
    bowlingTeamId: innings.bowlingTeamId,
    status: innings.status === 'COMPLETED' ? 'completed' : 'in_progress',
    totalRuns: innings.totalRuns,
    wickets: innings.wickets,
    legalBalls: innings.legalBalls,
    overs: formatOvers(innings.legalBalls),
    runRate: computeRunRate(innings.totalRuns, innings.legalBalls),
    target: innings.target,
  };
}

export interface PartnershipRow {
  wicketNumber: number;
  batter1Id: string;
  batter2Id: string;
  runs: number;
  balls: number;
  unbroken: boolean;
  startScore: number;
  batter1Name: string;
  batter2Name: string;
}

export function toPartnershipDto(row: PartnershipRow): PartnershipDto {
  return {
    wicketNumber: row.wicketNumber,
    batter1Id: row.batter1Id,
    batter1Name: row.batter1Name,
    batter2Id: row.batter2Id,
    batter2Name: row.batter2Name,
    runs: row.runs,
    balls: row.balls,
    unbroken: row.unbroken,
    startScore: row.startScore,
  };
}

export function toFallOfWicketDto(
  row: {
    wicketNumber: number;
    runs: number;
    legalBalls: number;
    overs: string;
    batterId: string;
    batterRuns: number;
    dismissalType: FallOfWicketDto['dismissalType'];
  },
  batterName: string,
): FallOfWicketDto {
  return {
    wicketNumber: row.wicketNumber,
    runs: row.runs,
    legalBalls: row.legalBalls,
    overs: row.overs,
    batterId: row.batterId,
    batterName,
    batterRuns: row.batterRuns,
    dismissalType: row.dismissalType,
  };
}
