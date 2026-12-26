import { prisma, toPublicStatus } from '@krikbuzz/database';
import { buildDismissalText, type MatchState as EngineMatchState } from '@krikbuzz/cricket-engine';
import { computeEconomy, computeRunRate, computeStrikeRate, formatOvers } from '@krikbuzz/shared';
import type {
  InningsStatsDto,
  MatchStatsDto,
  OverSummaryDto,
  ScorecardBatterDto,
  ScorecardBowlerDto,
  ScorecardDto,
  ScorecardInningsDto,
  TeamDto,
} from '@krikbuzz/contracts';
import { resolveCycle } from '../../services/match-lookup';
import { toPartnershipDto, toTeamDto } from '../matches/match.mapper';

function teamMap(home: TeamDto, away: TeamDto): Map<string, TeamDto> {
  return new Map([
    [home.id, home],
    [away.id, away],
  ]);
}

/**
 * Full scorecard for a match cycle, built from persisted aggregates
 * (Innings, BattingStatistics, BowlingStatistics, Partnership) plus the engine
 * state for fall-of-wicket and live indicator details.
 */
export async function getScorecard(identifier: string, options: { cycleId?: string } = {}): Promise<ScorecardDto> {
  const match = await prisma.match.findFirst({
    where: { OR: [{ publicId: identifier }, { id: identifier }] },
    include: { homeTeam: true, awayTeam: true },
  });
  if (!match) {
    const { DomainError } = await import('@krikbuzz/database');
    throw new DomainError('MATCH_NOT_FOUND', `Match "${identifier}" was not found`, 404);
  }
  const homeTeam = toTeamDto(match.homeTeam);
  const awayTeam = toTeamDto(match.awayTeam);
  const teams = teamMap(homeTeam, awayTeam);
  const base = {
    matchId: match.publicId,
    title: match.title,
    matchStatus: toPublicStatus(match.status),
    format: match.format,
    venue: match.venue,
    resultSummary: match.resultSummary,
    homeTeam,
    awayTeam,
  };

  const cycle = await resolveCycle(match.id, options.cycleId);
  if (!cycle) {
    return { ...base, cycleId: null, cycleNumber: null, innings: [] };
  }

  const inningsRows = await prisma.innings.findMany({
    where: { cycleId: cycle.id },
    orderBy: { inningsNumber: 'asc' },
    include: {
      battingStats: true,
      bowlingStats: true,
      partnerships: true,
    },
  });

  const dotCounts = await prisma.ball.groupBy({
    by: ['inningsId'],
    where: { cycleId: cycle.id, legalBall: true, totalRuns: 0 },
    _count: { _all: true },
  });
  const dotsByInnings = new Map(dotCounts.map((row) => [row.inningsId, row._count._all]));

  const state = cycle.state as unknown as EngineMatchState | null;
  const isLiveCycle =
    match.currentCycleId === cycle.id && (match.status === 'LIVE' || match.status === 'INNINGS_BREAK');

  // Load every player referenced by statistics and partnerships in one query.
  const playerIds = new Set<string>();
  for (const innings of inningsRows) {
    for (const stat of innings.battingStats) {
      playerIds.add(stat.playerId);
      if (stat.dismissedByBowlerId) playerIds.add(stat.dismissedByBowlerId);
      if (stat.fielderId) playerIds.add(stat.fielderId);
    }
    for (const stat of innings.bowlingStats) playerIds.add(stat.playerId);
    for (const partnership of innings.partnerships) {
      playerIds.add(partnership.batter1Id);
      playerIds.add(partnership.batter2Id);
    }
  }
  const players = playerIds.size
    ? await prisma.player.findMany({
        where: { id: { in: [...playerIds] } },
        select: { id: true, fullName: true, role: true },
      })
    : [];
  const playerMap = new Map(players.map((p) => [p.id, p]));
  const nameOf = (id: string | null | undefined) => (id ? (playerMap.get(id)?.fullName ?? 'Unknown') : null);

  const mappedInnings: ScorecardInningsDto[] = inningsRows.map((row) => {
    const battingTeam = teams.get(row.battingTeamId) ?? homeTeam;
    const bowlingTeam = teams.get(row.bowlingTeamId) ?? awayTeam;
    const engineInnings = state?.innings.find((i) => i.number === row.inningsNumber) ?? null;
    const liveInnings = isLiveCycle && engineInnings && row.status === 'IN_PROGRESS';

    const batterStats = [...row.battingStats].sort((a, b) => a.battingPosition - b.battingPosition);
    const batting: ScorecardBatterDto[] = [];
    const yetToBat: ScorecardInningsDto['yetToBat'] = [];
    for (const stat of batterStats) {
      const player = playerMap.get(stat.playerId);
      if (stat.status === 'YET_TO_BAT') {
        yetToBat.push({
          playerId: stat.playerId,
          name: nameOf(stat.playerId) ?? stat.playerId,
          role: player?.role ?? 'BATTER',
        });
        continue;
      }
      const bowlerName = nameOf(stat.dismissedByBowlerId);
      const fielderName = nameOf(stat.fielderId);
      batting.push({
        playerId: stat.playerId,
        name: nameOf(stat.playerId) ?? stat.playerId,
        role: player?.role ?? 'BATTER',
        battingPosition: stat.battingPosition,
        runs: stat.runs,
        balls: stat.balls,
        fours: stat.fours,
        sixes: stat.sixes,
        strikeRate: computeStrikeRate(stat.runs, stat.balls),
        status: stat.status,
        isStriker: Boolean(liveInnings && engineInnings?.strikerId === stat.playerId),
        isNonStriker: Boolean(liveInnings && engineInnings?.nonStrikerId === stat.playerId),
        dismissal:
          stat.status === 'OUT' && stat.dismissalType
            ? {
                type: stat.dismissalType,
                text: buildDismissalText(stat.dismissalType, bowlerName, fielderName),
                bowlerId: stat.dismissedByBowlerId,
                bowlerName,
              }
            : null,
      });
    }

    const bowling: ScorecardBowlerDto[] = [...row.bowlingStats]
      .filter((stat) => stat.legalBalls > 0 || stat.wides > 0 || stat.noBalls > 0 || stat.wickets > 0)
      .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
      .map((stat) => ({
        playerId: stat.playerId,
        name: nameOf(stat.playerId) ?? stat.playerId,
        legalBalls: stat.legalBalls,
        overs: formatOvers(stat.legalBalls),
        maidens: stat.maidens,
        runsConceded: stat.runsConceded,
        wickets: stat.wickets,
        economy: computeEconomy(stat.runsConceded, stat.legalBalls),
        wides: stat.wides,
        noBalls: stat.noBalls,
        isBowling: Boolean(liveInnings && engineInnings?.bowlerId === stat.playerId),
      }));

    const partnerships = [...row.partnerships]
      .sort((a, b) => a.wicketNumber - b.wicketNumber)
      .map((partnership) =>
        toPartnershipDto({
          wicketNumber: partnership.wicketNumber,
          batter1Id: partnership.batter1Id,
          batter2Id: partnership.batter2Id,
          batter1Name: nameOf(partnership.batter1Id) ?? partnership.batter1Id,
          batter2Name: nameOf(partnership.batter2Id) ?? partnership.batter2Id,
          runs: partnership.runs,
          balls: partnership.balls,
          unbroken: partnership.unbroken,
          startScore: partnership.startScore,
        }),
      );
    const currentPartnership = liveInnings ? ([...partnerships].reverse().find((p) => p.unbroken) ?? null) : null;

    const extras = {
      wides: row.wides,
      noBalls: row.noBalls,
      byes: row.byes,
      legByes: row.legByes,
      total: row.wides + row.noBalls + row.byes + row.legByes,
    };

    const fours = batting.reduce((sum, b) => sum + b.fours, 0);
    const sixes = batting.reduce((sum, b) => sum + b.sixes, 0);

    return {
      number: row.inningsNumber,
      battingTeam,
      bowlingTeam,
      status: row.status === 'COMPLETED' ? 'completed' : 'in_progress',
      endReason: row.endReason,
      totalRuns: row.totalRuns,
      wickets: row.wickets,
      legalBalls: row.legalBalls,
      overs: formatOvers(row.legalBalls),
      runRate: computeRunRate(row.totalRuns, row.legalBalls),
      target: row.target,
      extras,
      batting,
      yetToBat,
      bowling,
      fallOfWickets: (engineInnings?.fallOfWickets ?? []).map((fow) => ({
        wicketNumber: fow.wicketNumber,
        runs: fow.runs,
        legalBalls: fow.legalBalls,
        overs: fow.overs,
        batterId: fow.batterId,
        batterName: nameOf(fow.batterId) ?? fow.batterId,
        batterRuns: fow.batterRuns,
        dismissalType: fow.dismissalType,
      })),
      partnerships,
      currentPartnership,
      topBatters: [...batting].sort((a, b) => b.runs - a.runs || b.strikeRate - a.strikeRate).slice(0, 5),
      topBowlers: [...bowling]
        .sort((a, b) => b.wickets - a.wickets || a.economy - b.economy || b.legalBalls - a.legalBalls)
        .slice(0, 5),
      boundaryCounts: { fours, sixes, total: fours + sixes },
      dotBalls: dotsByInnings.get(row.id) ?? 0,
    };
  });

  return {
    ...base,
    cycleId: cycle.id,
    cycleNumber: cycle.cycleNumber,
    innings: mappedInnings,
  };
}

/** Match statistics: over-by-over runs, progression and leaders from real deliveries. */
export async function getMatchStats(identifier: string, options: { cycleId?: string } = {}): Promise<MatchStatsDto> {
  const scorecard = await getScorecard(identifier, options);
  if (!scorecard.cycleId) {
    return {
      matchId: scorecard.matchId,
      cycleId: null,
      cycleNumber: null,
      status: scorecard.matchStatus,
      generatedAt: new Date().toISOString(),
      innings: [],
    };
  }
  const ballRows = await prisma.ball.findMany({
    where: { cycleId: scorecard.cycleId },
    select: { inningsNumber: true, over: true, totalRuns: true, isWicket: true },
    orderBy: { seq: 'asc' },
  });

  const inningsStats: InningsStatsDto[] = scorecard.innings.map((innings) => {
    const overMap = new Map<number, { runs: number; wickets: number }>();
    for (const ball of ballRows) {
      if (ball.inningsNumber !== innings.number) continue;
      const entry = overMap.get(ball.over) ?? { runs: 0, wickets: 0 };
      entry.runs += ball.totalRuns;
      if (ball.isWicket) entry.wickets += 1;
      overMap.set(ball.over, entry);
    }
    let cumulativeRuns = 0;
    let cumulativeWickets = 0;
    const overByOver: OverSummaryDto[] = [...overMap.entries()]
      .sort((a, b) => a[0] - b[0])
      .map(([over, entry]) => {
        cumulativeRuns += entry.runs;
        cumulativeWickets += entry.wickets;
        return {
          over,
          runs: entry.runs,
          wickets: entry.wickets,
          cumulativeRuns,
          cumulativeWickets,
        };
      });

    return {
      number: innings.number,
      battingTeamId: innings.battingTeam.id,
      bowlingTeamId: innings.bowlingTeam.id,
      totalRuns: innings.totalRuns,
      wickets: innings.wickets,
      legalBalls: innings.legalBalls,
      overs: innings.overs,
      runRate: innings.runRate,
      extras: innings.extras,
      boundaryCounts: innings.boundaryCounts,
      dotBalls: innings.dotBalls,
      overByOver,
      topBatters: innings.topBatters,
      topBowlers: innings.topBowlers,
      currentPartnership: innings.currentPartnership,
      fallOfWickets: innings.fallOfWickets,
    };
  });

  return {
    matchId: scorecard.matchId,
    cycleId: scorecard.cycleId,
    cycleNumber: scorecard.cycleNumber,
    status: scorecard.matchStatus,
    generatedAt: new Date().toISOString(),
    innings: inningsStats,
  };
}
