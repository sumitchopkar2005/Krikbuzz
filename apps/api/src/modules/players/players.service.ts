import { DomainError, prisma } from '@krikbuzz/database';
import { computeEconomy, computeStrikeRate, formatOvers, round2 } from '@krikbuzz/shared';
import type { PlayerCareerStatsDto, PlayerDetailDto, PlayerPerformanceDto } from '@krikbuzz/contracts';
import { toPlayerDto } from '../matches/match.mapper';

/**
 * Player profile with career statistics aggregated from persisted simulated
 * deliveries (BattingStatistics / BowlingStatistics). All figures are synthetic.
 */
export async function getPlayerDetail(identifier: string): Promise<PlayerDetailDto> {
  const player = await prisma.player.findFirst({
    where: { OR: [{ id: identifier }] },
    include: { team: true },
  });
  if (!player) throw new DomainError('PLAYER_NOT_FOUND', `Player "${identifier}" was not found`, 404);

  const battedFilter = {
    OR: [{ status: 'OUT' as const }, { status: 'NOT_OUT' as const, balls: { gt: 0 } }],
  };
  const [
    batAggregate,
    outs,
    notOuts,
    fifties,
    hundreds,
    highestInnings,
    bowlAggregate,
    bestBowling,
    matchSelections,
    recentBatting,
  ] = await Promise.all([
    prisma.battingStatistics.aggregate({
      where: { playerId: player.id, ...battedFilter },
      _sum: { runs: true, balls: true, fours: true, sixes: true },
      _count: { _all: true },
    }),
    prisma.battingStatistics.count({ where: { playerId: player.id, status: 'OUT' } }),
    prisma.battingStatistics.count({ where: { playerId: player.id, status: 'NOT_OUT', balls: { gt: 0 } } }),
    prisma.battingStatistics.count({ where: { playerId: player.id, ...battedFilter, runs: { gte: 50, lt: 100 } } }),
    prisma.battingStatistics.count({ where: { playerId: player.id, ...battedFilter, runs: { gte: 100 } } }),
    prisma.battingStatistics.findFirst({
      where: { playerId: player.id, ...battedFilter },
      orderBy: { runs: 'desc' },
      select: { runs: true },
    }),
    prisma.bowlingStatistics.aggregate({
      where: { playerId: player.id },
      _sum: { legalBalls: true, runsConceded: true, wickets: true, maidens: true, wides: true, noBalls: true },
      _count: { _all: true },
    }),
    prisma.bowlingStatistics.findFirst({
      where: { playerId: player.id, wickets: { gt: 0 } },
      orderBy: [{ wickets: 'desc' }, { runsConceded: 'asc' }],
      select: { wickets: true, runsConceded: true },
    }),
    prisma.matchPlayer.findMany({
      where: { playerId: player.id },
      select: { matchId: true },
      distinct: ['matchId'],
    }),
    prisma.battingStatistics.findMany({
      where: { playerId: player.id },
      orderBy: [{ innings: { startedAt: 'desc' } }],
      take: 24,
      include: {
        innings: {
          include: {
            cycle: { include: { match: { select: { publicId: true, title: true } } } },
          },
        },
      },
    }),
  ]);

  const batSum = batAggregate._sum;
  const runs = batSum.runs ?? 0;
  const ballsFaced = batSum.balls ?? 0;
  const bowlSum = bowlAggregate._sum;
  const legalBallsBowled = bowlSum.legalBalls ?? 0;
  const runsConceded = bowlSum.runsConceded ?? 0;

  const career: PlayerCareerStatsDto = {
    matches: matchSelections.length,
    inningsBatted: batAggregate._count._all,
    runs,
    ballsFaced,
    strikeRate: computeStrikeRate(runs, ballsFaced),
    fours: batSum.fours ?? 0,
    sixes: batSum.sixes ?? 0,
    highestScore: highestInnings?.runs ?? 0,
    notOuts,
    fifties,
    hundreds,
    battingAverage: outs > 0 ? round2(runs / outs) : null,
    inningsBowled: bowlAggregate._count._all,
    legalBallsBowled,
    oversBowled: formatOvers(legalBallsBowled),
    runsConceded,
    wickets: bowlSum.wickets ?? 0,
    economy: computeEconomy(runsConceded, legalBallsBowled),
    bestBowlingWickets: bestBowling?.wickets ?? null,
    bestBowlingRuns: bestBowling?.runsConceded ?? null,
    maidens: bowlSum.maidens ?? 0,
    wides: bowlSum.wides ?? 0,
    noBalls: bowlSum.noBalls ?? 0,
  };

  // Recent performances: innings where the player batted or bowled, newest first.
  const inningsIds = recentBatting.map((row) => row.inningsId);
  const bowlingRows = inningsIds.length
    ? await prisma.bowlingStatistics.findMany({
        where: { playerId: player.id, inningsId: { in: inningsIds } },
      })
    : [];
  const bowlingByInnings = new Map(bowlingRows.map((row) => [row.inningsId, row]));

  const recentPerformances: PlayerPerformanceDto[] = [];
  for (const row of recentBatting) {
    const bowled = bowlingByInnings.get(row.inningsId);
    const batted = row.status === 'OUT' || row.balls > 0;
    const bowledInInnings = Boolean(bowled && (bowled.legalBalls > 0 || bowled.wides > 0 || bowled.noBalls > 0));
    if (!batted && !bowledInInnings) continue;
    recentPerformances.push({
      matchId: row.innings.cycle.match.publicId,
      matchTitle: row.innings.cycle.match.title,
      cycleId: row.cycleId,
      inningsNumber: row.inningsNumber,
      runs: row.runs,
      balls: row.balls,
      fours: row.fours,
      sixes: row.sixes,
      strikeRate: computeStrikeRate(row.runs, row.balls),
      status: row.status,
      didBowl: bowledInInnings,
      wickets: bowledInInnings && bowled ? bowled.wickets : 0,
      runsConceded: bowledInInnings && bowled ? bowled.runsConceded : 0,
      legalBallsBowled: bowledInInnings && bowled ? bowled.legalBalls : 0,
      economy: bowledInInnings && bowled ? computeEconomy(bowled.runsConceded, bowled.legalBalls) : 0,
      startedAt: row.innings.startedAt.toISOString(),
    });
    if (recentPerformances.length >= 5) break;
  }

  return {
    ...toPlayerDto(player, player.team),
    isSynthetic: player.isSynthetic,
    career,
    recentPerformances,
  };
}
