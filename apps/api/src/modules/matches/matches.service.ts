import { DomainError, prisma, stepMatchOnce, toPublicStatus, type SimulationEventPayload } from '@krikbuzz/database';
import type { Prisma } from '@prisma/client';
import { buildCommentaryText, buildDismissalText, type MatchState as EngineMatchState } from '@krikbuzz/cricket-engine';
import {
  EVENT_BADGES,
  computeRequiredRunRate,
  computeRunRate,
  formatBallSlot,
  formatOvers,
  isBoundaryEvent,
  isExtraEvent,
  type BallEventType,
} from '@krikbuzz/shared';
import type {
  BallDto,
  BatterLiveDto,
  BallsResponseDto,
  BowlerLiveDto,
  CommentaryItemDto,
  CommentaryResponseDto,
  CyclesResponseDto,
  LiveSnapshotDto,
  MatchCycleDto,
  MatchDetailDto,
  MatchEventDto,
  MatchListItemDto,
  MatchStatusValue,
  PartnershipsResponseDto,
  PlayerDto,
} from '@krikbuzz/contracts';
import { publishSimulationEvent } from '../../services/event-publisher';
import { settleOver } from '../predictions/predictions.controller';
import { logger } from '../../logger';
import { resolveCycle, resolveMatch } from '../../services/match-lookup';
import {
  toBallDto,
  toFallOfWicketDto,
  toInningsSummaryDto,
  toPartnershipDto,
  toPlayerDto,
  toTeamDto,
} from './match.mapper';

export type MatchListRow = Prisma.MatchGetPayload<{
  include: {
    homeTeam: true;
    awayTeam: true;
    currentCycle: { select: { id: true; cycleNumber: true; status: true } };
    innings: true;
  };
}>;

/** Map a match row (with teams, current cycle and innings) to the public list item shape. */
export function mapMatchRowToList(match: MatchListRow): MatchListItemDto {
  const status = toPublicStatus(match.status);
  const cycleInnings = match.currentCycle
    ? match.innings.filter((i) => (i as any).cycleId === match.currentCycle!.id)
    : match.innings;
  const currentInnings =
    cycleInnings.find((i) => i.inningsNumber === match.currentInningsNumber) ??
    cycleInnings[cycleInnings.length - 1];
  const live =
    (status === 'live' || status === 'innings_break') && currentInnings
      ? {
          battingTeamId: currentInnings.battingTeamId,
          bowlingTeamId: currentInnings.bowlingTeamId,
          score: {
            runs: currentInnings.totalRuns,
            wickets: currentInnings.wickets,
            overs: formatOvers(currentInnings.legalBalls),
          },
          lastSeq: match.lastSeq,
          lastBallAt: match.lastBallAt ? match.lastBallAt.toISOString() : null,
        }
      : null;
  return {
    id: match.publicId,
    title: match.title,
    format: match.format,
    oversPerInnings: match.oversPerInnings,
    venue: match.venue,
    status,
    scheduledStart: match.scheduledStart.toISOString(),
    isSimulated: match.isSimulated,
    isFeatured: match.isFeatured,
    homeTeam: toTeamDto(match.homeTeam),
    awayTeam: toTeamDto(match.awayTeam),
    currentCycle: match.currentCycle
      ? {
          id: match.currentCycle.id,
          cycleNumber: match.currentCycle.cycleNumber,
          status: cycleStatusPublic(match.currentCycle.status),
        }
      : null,
    currentInningsNumber: match.currentInningsNumber,
    target: match.target,
    resultSummary: match.resultSummary,
    winnerTeamId: match.winnerTeamId,
    innings: cycleInnings.map(toInningsSummaryDto),
    live,
  };
}

const STATUS_RANK: Record<MatchStatusValue, number> = {
  live: 0,
  innings_break: 1,
  upcoming: 2,
  completed: 3,
  abandoned: 4,
};

function cycleStatusPublic(status: string): 'live' | 'innings_break' | 'completed' {
  if (status === 'INNINGS_BREAK') return 'innings_break';
  if (status === 'COMPLETED') return 'completed';
  return 'live';
}

/** List matches with optional status filter and text search. Public. */
export async function listMatches(query: { status: string; q?: string; limit: number }): Promise<{
  matches: MatchListItemDto[];
  total: number;
}> {
  const where: Prisma.MatchWhereInput = {};
  if (query.status === 'live') where.status = 'LIVE';
  else if (query.status === 'upcoming') where.status = 'UPCOMING';
  else if (query.status === 'completed') where.status = 'COMPLETED';
  else if (query.status === 'innings_break') where.status = 'INNINGS_BREAK';
  else if (query.status === 'abandoned') where.status = 'ABANDONED';

  if (query.q) {
    const q = query.q;
    where.OR = [
      { title: { contains: q, mode: 'insensitive' } },
      { venue: { contains: q, mode: 'insensitive' } },
      { publicId: { contains: q, mode: 'insensitive' } },
      { homeTeam: { name: { contains: q, mode: 'insensitive' } } },
      { awayTeam: { name: { contains: q, mode: 'insensitive' } } },
      { homeTeam: { shortName: { contains: q, mode: 'insensitive' } } },
      { awayTeam: { shortName: { contains: q, mode: 'insensitive' } } },
    ];
  }

  const rows = await prisma.match.findMany({
    where,
    include: {
      homeTeam: true,
      awayTeam: true,
      currentCycle: { select: { id: true, cycleNumber: true, status: true } },
      innings: { orderBy: { inningsNumber: 'asc' } },
    },
  });

  const items: MatchListItemDto[] = rows.map(mapMatchRowToList);

  items.sort((a, b) => {
    const rank = STATUS_RANK[a.status] - STATUS_RANK[b.status];
    if (rank !== 0) return rank;
    if (a.isFeatured !== b.isFeatured) return a.isFeatured ? -1 : 1;
    const timeA = new Date(a.scheduledStart).getTime();
    const timeB = new Date(b.scheduledStart).getTime();
    if (a.status === 'upcoming') return timeA - timeB;
    return timeB - timeA;
  });

  const total = items.length;
  return { matches: items.slice(0, query.limit), total };
}

async function buildLiveSnapshot(
  match: Awaited<ReturnType<typeof resolveMatch>>,
  state: EngineMatchState,
): Promise<LiveSnapshotDto> {
  const cycle = match.currentCycle!;
  const innings = state.innings[state.currentInningsIndex] ?? state.innings[state.innings.length - 1]!;
  const battingTeam = state.teams.find((t) => t.id === innings.battingTeamId);
  const bowlingTeam = state.teams.find((t) => t.id === innings.bowlingTeamId);
  const nameOfBat = (id: string | null) => (id ? (battingTeam?.players.find((p) => p.id === id)?.name ?? '') : '');
  const nameOfBowl = (id: string | null) => (id ? (bowlingTeam?.players.find((p) => p.id === id)?.name ?? '') : '');

  const maxBalls = state.format.oversPerInnings * 6;
  const ballsRemaining = Math.max(0, maxBalls - innings.legalBalls);
  const target = innings.target ?? state.innings[1]?.target ?? null;
  const runsRemaining = target !== null ? Math.max(0, target - innings.totalRuns) : null;
  const inProgress = innings.status === 'IN_PROGRESS';
  const requiredRunRate =
    target !== null && inProgress && runsRemaining !== null
      ? computeRequiredRunRate(runsRemaining, ballsRemaining)
      : null;

  const makeBatter = (playerId: string | null, isStriker: boolean): BatterLiveDto | null => {
    if (!playerId) return null;
    const stats = innings.batting[playerId];
    if (!stats) return null;
    return {
      playerId,
      name: nameOfBat(playerId),
      runs: stats.runs,
      balls: stats.balls,
      fours: stats.fours,
      sixes: stats.sixes,
      strikeRate: stats.balls > 0 ? Math.round((stats.runs / stats.balls) * 10000) / 100 : 0,
      isStriker,
    };
  };

  let bowler: BowlerLiveDto | null = null;
  if (innings.bowlerId) {
    const stats = innings.bowling[innings.bowlerId];
    if (stats) {
      bowler = {
        playerId: innings.bowlerId,
        name: nameOfBowl(innings.bowlerId),
        legalBalls: stats.legalBalls,
        overs: formatOvers(stats.legalBalls),
        maidens: stats.maidens,
        runsConceded: stats.runsConceded,
        wickets: stats.wickets,
        economy: stats.legalBalls > 0 ? Math.round((stats.runsConceded * 6 * 100) / stats.legalBalls) / 100 : 0,
        wides: stats.wides,
        noBalls: stats.noBalls,
      };
    }
  }

  const lastPartnership = innings.partnerships[innings.partnerships.length - 1] ?? null;
  const partnership = lastPartnership
    ? toPartnershipDto({
        ...lastPartnership,
        batter1Name: nameOfBat(lastPartnership.batter1Id),
        batter2Name: nameOfBat(lastPartnership.batter2Id),
      })
    : null;

  const [recentRows, eventRows] = await Promise.all([
    prisma.ball.findMany({
      where: { cycleId: cycle.id, inningsNumber: innings.number },
      orderBy: { seq: 'desc' },
      take: 12,
    }),
    prisma.matchEvent.findMany({
      where: { cycleId: cycle.id },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: 8,
    }),
  ]);

  const events: MatchEventDto[] = eventRows
    .slice()
    .reverse()
    .map((event) => ({
      id: event.id,
      type: event.type,
      title: event.title,
      description: event.description,
      inningsNumber: event.inningsNumber,
      volume: event.volume,
      seq: event.seq,
      createdAt: event.createdAt.toISOString(),
    }));

  return {
    cycleId: cycle.id,
    cycleNumber: cycle.cycleNumber,
    status: toPublicStatus(match.status),
    inningsNumber: innings.number,
    battingTeamId: innings.battingTeamId,
    bowlingTeamId: innings.bowlingTeamId,
    score: {
      runs: innings.totalRuns,
      wickets: innings.wickets,
      overs: formatOvers(innings.legalBalls),
      legalBalls: innings.legalBalls,
    },
    runRate: computeRunRate(innings.totalRuns, innings.legalBalls),
    requiredRunRate,
    runsRemaining,
    ballsRemaining,
    target,
    freeHit: innings.freeHit,
    striker: makeBatter(innings.strikerId, true),
    nonStriker: makeBatter(innings.nonStrikerId, false),
    bowler,
    partnership,
    recentBalls: recentRows.reverse().map(toBallDto),
    fallOfWickets: innings.fallOfWickets.map((fow) => toFallOfWicketDto(fow, nameOfBat(fow.batterId))),
    events,
    lastSeq: match.lastSeq,
    lastUpdatedAt: match.lastBallAt ? match.lastBallAt.toISOString() : null,
  };
}

/** Full match detail used by the match centre header and live page. Public. */
export async function getMatchDetail(identifier: string): Promise<MatchDetailDto> {
  const match = await resolveMatch(identifier);
  const status = toPublicStatus(match.status);
  const state = match.currentCycle ? (match.currentCycle.state as unknown as EngineMatchState) : null;

  const live =
    state && (status === 'live' || status === 'innings_break') ? await buildLiveSnapshot(match, state) : null;

  // Squads: playing XI of the current cycle, or the full squad for upcoming fixtures.
  let squads: { home: PlayerDto[]; away: PlayerDto[] };
  if (match.currentCycleId) {
    const selections = await prisma.matchPlayer.findMany({
      where: { cycleId: match.currentCycleId },
      include: { player: true },
      orderBy: [{ battingOrder: 'asc' }],
    });
    const home: PlayerDto[] = [];
    const away: PlayerDto[] = [];
    for (const selection of selections) {
      const dto = toPlayerDto(
        selection.player,
        selection.teamId === match.homeTeamId ? match.homeTeam : match.awayTeam,
      );
      if (selection.teamId === match.homeTeamId) home.push(dto);
      else if (selection.teamId === match.awayTeamId) away.push(dto);
    }
    squads = { home, away };
  } else {
    const players = await prisma.player.findMany({
      where: { teamId: { in: [match.homeTeamId, match.awayTeamId] } },
      orderBy: [{ squadOrder: 'asc' }, { fullName: 'asc' }],
    });
    squads = {
      home: players.filter((p) => p.teamId === match.homeTeamId).map((p) => toPlayerDto(p, match.homeTeam)),
      away: players.filter((p) => p.teamId === match.awayTeamId).map((p) => toPlayerDto(p, match.awayTeam)),
    };
  }

  let toss: MatchDetailDto['toss'] = null;
  if (match.tossWinnerTeamId && match.tossDecision) {
    const winner = match.tossWinnerTeamId === match.homeTeamId ? match.homeTeam : match.awayTeam;
    toss = {
      winnerTeamId: match.tossWinnerTeamId,
      winnerTeamName: winner.name,
      decision: match.tossDecision,
      text: `${winner.name} won the toss and chose to ${match.tossDecision === 'BAT' ? 'bat' : 'bowl'}`,
    };
  }

  return {
    id: match.publicId,
    title: match.title,
    format: match.format,
    oversPerInnings: match.oversPerInnings,
    maxOversPerBowler: match.maxOversPerBowler,
    venue: match.venue,
    status,
    scheduledStart: match.scheduledStart.toISOString(),
    isSimulated: match.isSimulated,
    isFeatured: match.isFeatured,
    homeTeam: toTeamDto(match.homeTeam),
    awayTeam: toTeamDto(match.awayTeam),
    toss,
    currentCycle: match.currentCycle
      ? {
          id: match.currentCycle.id,
          cycleNumber: match.currentCycle.cycleNumber,
          status: cycleStatusPublic(match.currentCycle.status),
          startedAt: match.currentCycle.startedAt.toISOString(),
          completedAt: match.currentCycle.completedAt ? match.currentCycle.completedAt.toISOString() : null,
        }
      : null,
    currentInningsNumber: match.currentInningsNumber,
    target: match.target ?? null,
    result:
      match.resultSummary && match.resultType
        ? { resultType: match.resultType, winnerTeamId: match.winnerTeamId, summary: match.resultSummary }
        : null,
    innings: match.innings
      .filter((i) => !match.currentCycleId || i.cycleId === match.currentCycleId)
      .map(toInningsSummaryDto),
    live,
    squads,
    lastSeq: match.lastSeq,
    lastUpdatedAt: match.lastBallAt ? match.lastBallAt.toISOString() : null,
  };
}

/**
 * Replay endpoint: every persisted delivery with seq > since, ordered by seq
 * ascending, spanning all innings and match cycles. Never truncated.
 */
export async function getBalls(identifier: string, since: number): Promise<BallsResponseDto> {
  const match = await prisma.match.findFirst({
    where: { OR: [{ publicId: identifier }, { id: identifier }] },
    select: { id: true },
  });
  if (!match) {
    throw new DomainError('MATCH_NOT_FOUND', `Match "${identifier}" was not found`, 404);
  }
  const balls = await prisma.ball.findMany({
    where: { matchId: match.id, seq: { gt: since } },
    orderBy: { seq: 'asc' },
  });
  return { balls: balls.map(toBallDto) };
}

/** All match cycles (current and historical) with innings summaries. */
export async function getCycles(identifier: string): Promise<CyclesResponseDto> {
  const match = await prisma.match.findFirst({
    where: { OR: [{ publicId: identifier }, { id: identifier }] },
    select: { id: true, publicId: true, currentCycleId: true },
  });
  if (!match) {
    throw new DomainError('MATCH_NOT_FOUND', `Match "${identifier}" was not found`, 404);
  }
  const cycles = await prisma.matchCycle.findMany({
    where: { matchId: match.id },
    orderBy: { cycleNumber: 'desc' },
    include: { tossWinnerTeam: true, innings: { orderBy: { inningsNumber: 'asc' } } },
  });
  const dtos: MatchCycleDto[] = cycles.map((cycle) => ({
    id: cycle.id,
    cycleNumber: cycle.cycleNumber,
    status: cycleStatusPublic(cycle.status),
    toss:
      cycle.tossWinnerTeam && cycle.tossDecision
        ? `${cycle.tossWinnerTeam.name} won the toss and chose to ${cycle.tossDecision === 'BAT' ? 'bat' : 'bowl'}`
        : null,
    startedAt: cycle.startedAt.toISOString(),
    completedAt: cycle.completedAt ? cycle.completedAt.toISOString() : null,
    resultSummary: cycle.resultSummary,
    winnerTeamId: cycle.winnerTeamId,
    firstSeq: cycle.firstSeq,
    lastSeq: cycle.lastSeq,
    innings: cycle.innings.map(toInningsSummaryDto),
  }));
  return { matchId: match.publicId, currentCycleId: match.currentCycleId, cycles: dtos };
}

/** Partnerships for a cycle (defaults to the current/latest cycle). */
export async function getPartnerships(identifier: string, cycleId?: string): Promise<PartnershipsResponseDto> {
  const match = await resolveMatch(identifier);
  const cycle = await resolveCycle(match.id, cycleId);
  if (!cycle) return { matchId: match.publicId, cycleId: null, innings: [] };
  const rows = await prisma.partnership.findMany({
    where: { cycleId: cycle.id },
    orderBy: [{ inningsNumber: 'asc' }, { wicketNumber: 'asc' }],
    include: { batter1: { select: { fullName: true } }, batter2: { select: { fullName: true } } },
  });
  const byInnings = new Map<number, ReturnType<typeof toPartnershipDto>[]>();
  for (const row of rows) {
    const list = byInnings.get(row.inningsNumber) ?? [];
    list.push(
      toPartnershipDto({
        wicketNumber: row.wicketNumber,
        batter1Id: row.batter1Id,
        batter2Id: row.batter2Id,
        batter1Name: row.batter1.fullName,
        batter2Name: row.batter2.fullName,
        runs: row.runs,
        balls: row.balls,
        unbroken: row.unbroken,
        startScore: row.startScore,
      }),
    );
    byInnings.set(row.inningsNumber, list);
  }
  return {
    matchId: match.publicId,
    cycleId: cycle.id,
    innings: [...byInnings.entries()]
      .sort((a, b) => a[0] - b[0])
      .map(([number, partnerships]) => ({ number, partnerships })),
  };
}

/** Deterministic commentary derived from persisted deliveries, newest first. */
export async function getCommentary(
  identifier: string,
  query: {
    cycleId?: string;
    innings?: number;
    filter: 'all' | 'wickets' | 'boundaries' | 'extras';
    limit: number;
    beforeSeq?: number;
  },
): Promise<CommentaryResponseDto> {
  const match = await resolveMatch(identifier);
  const cycle = await resolveCycle(match.id, query.cycleId);
  if (!cycle) {
    return {
      matchId: match.publicId,
      cycleId: null,
      cycleNumber: null,
      items: [],
      nextBeforeSeq: null,
      hasMore: false,
      latestSeq: match.lastSeq,
    };
  }

  const where: Prisma.BallWhereInput = { cycleId: cycle.id };
  if (query.innings) where.inningsNumber = query.innings;
  if (query.beforeSeq !== undefined) where.seq = { lt: query.beforeSeq };
  if (query.filter === 'wickets') where.isWicket = true;
  else if (query.filter === 'boundaries') where.eventType = { in: ['FOUR', 'SIX'] };
  else if (query.filter === 'extras') where.extraType = { not: null };

  const rows = await prisma.ball.findMany({
    where,
    orderBy: { seq: 'desc' },
    take: query.limit + 1,
  });
  const hasMore = rows.length > query.limit;
  const page = rows.slice(0, query.limit);

  const ids = new Set<string>();
  for (const ball of page) {
    ids.add(ball.batterId);
    ids.add(ball.bowlerId);
    if (ball.dismissedPlayerId) ids.add(ball.dismissedPlayerId);
    if (ball.fielderId) ids.add(ball.fielderId);
  }
  const players = ids.size
    ? await prisma.player.findMany({ where: { id: { in: [...ids] } }, select: { id: true, fullName: true } })
    : [];
  const names = new Map(players.map((p) => [p.id, p.fullName]));
  const nameOf = (id: string | null | undefined) => (id ? (names.get(id) ?? 'Unknown') : 'Unknown');

  const aiRows = await prisma.aICommentary.findMany({ where: { cycleId: cycle.id, seq: { in: page.map(b=>b.seq) } } });
  const aiBySeq = new Map(aiRows.map((r) => [r.seq, r]));

  const items: CommentaryItemDto[] = page.map((ball) => {
    const batterName = nameOf(ball.batterId);
    const bowlerName = nameOf(ball.bowlerId);
    const dismissedPlayerName = ball.dismissedPlayerId ? nameOf(ball.dismissedPlayerId) : null;
    const dismissalText =
      ball.isWicket && ball.dismissalType
        ? buildDismissalText(ball.dismissalType, bowlerName, ball.fielderId ? nameOf(ball.fielderId) : null)
        : null;
    const eventType = ball.eventType as BallEventType;
    const deterministicText = buildCommentaryText({
      seq: ball.seq,
      eventType,
      batRuns: ball.batRuns,
      extraRuns: ball.extraRuns,
      extraType: ball.extraType,
      isWicket: ball.isWicket,
      dismissalType: ball.dismissalType,
      dismissalText,
      batterName,
      bowlerName,
      isFreeHit: ball.isFreeHit,
    });
    const aiRecord = aiBySeq.get(ball.seq);
    const text = aiRecord ? aiRecord.text : deterministicText;
    const source = aiRecord ? aiRecord.source : 'pending';
    return {
      id: ball.id,
      seq: ball.seq,
      cycleId: ball.cycleId,
      innings: ball.inningsNumber,
      over: ball.over,
      ballInOver: ball.ballInOver,
      slotLabel: formatBallSlot(ball.over, ball.ballInOver),
      eventType,
      badge: EVENT_BADGES[eventType],
      isWicket: ball.isWicket,
      isBoundary: isBoundaryEvent(eventType),
      isExtra: ball.extraType !== null || isExtraEvent(eventType),
      text,
      source,
      score: { runs: ball.scoreRuns, wickets: ball.scoreWickets, overs: ball.scoreOvers },
      batterName,
      bowlerName,
      dismissedPlayerName,
      timestamp: ball.timestamp.toISOString(),
    };
  });

  const oldest = items[items.length - 1];
  return {
    matchId: match.publicId,
    cycleId: cycle.id,
    cycleNumber: cycle.cycleNumber,
    items,
    nextBeforeSeq: hasMore && oldest ? oldest.seq : null,
    hasMore,
    latestSeq: cycle.lastSeq,
  };
}

export interface SimulateResult {
  matchId: string;
  cycleId: string;
  cycleNumber: number;
  cycleStarted: boolean;
  seq: number;
  inningsNumber: number;
  lastSeq: number;
  matchStatus: MatchStatusValue;
  cycleStatus: 'live' | 'innings_break' | 'completed';
  ball: BallDto;
  events: Array<{ type: string; title: string; description: string; inningsNumber: number | null }>;
  result: { resultType: string; winnerTeamId: string | null; summary: string } | null;
  idempotent: boolean;
}

/** Admin manual simulation using the same concurrency-safe engine as the daemon. */
export async function simulateMatch(identifier: string, idempotencyKey?: string): Promise<SimulateResult> {
  const match = await resolveMatch(identifier);
  const result = await stepMatchOnce(match.publicId, {
    idempotencyKey,
    publish: (event: SimulationEventPayload) => publishSimulationEvent(event),
  });
  // Settle predictions for a completed over (best-effort, idempotent).
  try {
    if (result.ball.ballInOver === 6 || result.result) {
      await settleOver(result.matchId, result.cycleId, result.ball.innings, result.ball.over);
    }
    if (result.result) {
      await prisma.prediction.updateMany({
        where: { cycleId: result.cycleId, status: { in: ['PENDING', 'LOCKED'] } },
        data: { status: 'CANCELLED', settledAt: new Date() },
      });
    }
  } catch (err) {
    logger?.warn?.({ err }, 'Prediction settlement failed');
  }
  return result;
}
