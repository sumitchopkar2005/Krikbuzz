import { randomInt, randomUUID } from 'node:crypto';
import type { Prisma, Ball } from '@prisma/client';
import type { BallDto, MatchStatusValue } from '@krikbuzz/contracts';
import {
  buildCycleStartEvents,
  createInitialMatchState,
  stepMatch,
  type EngineEvent,
  type InningsState,
  type MatchState,
} from '@krikbuzz/cricket-engine';
import type { EngineMatchStatus } from '@krikbuzz/cricket-engine';
import { formatOvers } from '@krikbuzz/shared';
import { prisma } from '../client';
import { DomainError } from '../errors';
import { selectPlayingXI } from './engine-config';

type Tx = Prisma.TransactionClient;

export interface SimulationEventPayload {
  outboxEventId: string;
  type: 'cycle.started' | 'ball.created' | 'match.completed';
  matchId: string;
  cycleId: string;
  cycleNumber: number;
  seq: number;
  status: MatchStatusValue;
  ball?: BallDto;
  result?: { resultType: string; winnerTeamId: string | null; summary: string };
  timestamp: string;
}

export interface StepOptions {
  now?: Date;
  idempotencyKey?: string;
  /** Called after commit for each outbox event. Failures are recorded on the outbox row. */
  publish?: (event: SimulationEventPayload) => Promise<void> | void;
}

export interface StepResult {
  matchId: string;
  cycleId: string;
  cycleNumber: number;
  cycleStarted: boolean;
  seq: number;
  ball: BallDto;
  inningsNumber: number;
  lastSeq: number;
  matchStatus: MatchStatusValue;
  cycleStatus: 'live' | 'innings_break' | 'completed';
  events: Array<{ type: string; title: string; description: string; inningsNumber: number | null }>;
  result: { resultType: string; winnerTeamId: string | null; summary: string } | null;
  idempotent: boolean;
}

export function toPublicStatus(
  status: EngineMatchStatus | 'UPCOMING' | 'LIVE' | 'INNINGS_BREAK' | 'COMPLETED' | 'ABANDONED',
): MatchStatusValue {
  switch (status) {
    case 'LIVE':
      return 'live';
    case 'INNINGS_BREAK':
      return 'innings_break';
    case 'COMPLETED':
      return 'completed';
    case 'ABANDONED':
      return 'abandoned';
    case 'UPCOMING':
      return 'upcoming';
    default:
      return 'upcoming';
  }
}

function cycleStatusToPublic(status: EngineMatchStatus): 'live' | 'innings_break' | 'completed' {
  if (status === 'INNINGS_BREAK') return 'innings_break';
  if (status === 'COMPLETED') return 'completed';
  return 'live';
}

function cycleStatusToDb(status: EngineMatchStatus): 'LIVE' | 'INNINGS_BREAK' | 'COMPLETED' {
  if (status === 'INNINGS_BREAK') return 'INNINGS_BREAK';
  if (status === 'COMPLETED') return 'COMPLETED';
  return 'LIVE';
}

export function toBallDto(ball: Ball): BallDto {
  return {
    id: ball.id,
    matchId: ball.matchId,
    cycleId: ball.cycleId,
    seq: ball.seq,
    innings: ball.inningsNumber,
    over: ball.over,
    ballInOver: ball.ballInOver,
    legalBall: ball.legalBall,
    batterId: ball.batterId,
    nonStrikerId: ball.nonStrikerId,
    bowlerId: ball.bowlerId,
    batRuns: ball.batRuns,
    extraRuns: ball.extraRuns,
    extraType: ball.extraType,
    totalRuns: ball.totalRuns,
    eventType: ball.eventType,
    isWicket: ball.isWicket,
    dismissalType: ball.dismissalType,
    dismissedPlayerId: ball.dismissedPlayerId,
    isFreeHit: ball.isFreeHit,
    score: { runs: ball.scoreRuns, wickets: ball.scoreWickets, overs: ball.scoreOvers },
    timestamp: ball.timestamp.toISOString(),
  };
}

function newOutboxId(): string {
  return `obx_${randomUUID().replace(/-/g, '')}`;
}

function newCycleId(): string {
  return `cyc_${randomUUID().replace(/-/g, '').slice(0, 24)}`;
}

/** Create the Innings row and empty BattingStatistics rows for an innings. */
async function createInningsRows(
  tx: Tx,
  matchId: string,
  cycleId: string,
  innings: InningsState,
  now: Date,
): Promise<{ id: string }> {
  const row = await tx.innings.create({
    data: {
      matchId,
      cycleId,
      inningsNumber: innings.number,
      battingTeamId: innings.battingTeamId,
      bowlingTeamId: innings.bowlingTeamId,
      target: innings.target,
      status: 'IN_PROGRESS',
      startedAt: new Date(innings.startedAt),
      createdAt: now,
    },
    select: { id: true },
  });

  const batters = Object.values(innings.batting).sort((a, b) => a.battingPosition - b.battingPosition);
  await tx.battingStatistics.createMany({
    data: batters.map((batter) => ({
      matchId,
      cycleId,
      inningsId: row.id,
      inningsNumber: innings.number,
      playerId: batter.playerId,
      teamId: innings.battingTeamId,
      battingPosition: batter.battingPosition,
      status: batter.battingPosition <= 2 ? ('NOT_OUT' as const) : ('YET_TO_BAT' as const),
      createdAt: now,
    })),
  });
  return row;
}

async function insertEvents(
  tx: Tx,
  matchId: string,
  cycleId: string,
  seq: number | null,
  events: EngineEvent[],
  now: Date,
): Promise<void> {
  if (events.length === 0) return;
  await tx.matchEvent.createMany({
    data: events.map((event) => ({
      matchId,
      cycleId,
      seq,
      inningsNumber: event.inningsNumber,
      type: event.type,
      title: event.title,
      description: event.description,
      playerId: event.playerId,
      volume: event.volume,
      data: (event.data ?? undefined) as Prisma.InputJsonValue | undefined,
      createdAt: now,
    })),
  });
}

function buildIdempotentResult(
  ball: Ball,
  publicId: string,
  cycle: { id: string; cycleNumber: number; status: string },
  matchStatus: MatchStatusValue,
  lastSeq: number,
): StepResult {
  const cycleStatus =
    cycle.status === 'INNINGS_BREAK' ? 'innings_break' : cycle.status === 'COMPLETED' ? 'completed' : 'live';
  return {
    matchId: publicId,
    cycleId: cycle.id,
    cycleNumber: cycle.cycleNumber,
    cycleStarted: false,
    seq: ball.seq,
    ball: toBallDto(ball),
    inningsNumber: ball.inningsNumber,
    lastSeq,
    matchStatus,
    cycleStatus,
    events: [],
    result: null,
    idempotent: true,
  };
}

/**
 * Generate and persist exactly one delivery for a match inside a single database
 * transaction.
 *
 * Concurrency safety:
 * - A transaction-scoped PostgreSQL advisory lock keyed by the match serialises
 *   all simulation steps for the match across processes (simulator daemon and
 *   admin /simulate requests).
 * - The delivery sequence is allocated by an atomic `lastSeq = lastSeq + 1`
 *   update on the Match row and is protected by a unique (matchId, seq) index.
 * - The new engine state, delivery row, innings aggregates, match summary,
 *   events, snapshots and outbox event commit together or not at all.
 *
 * When the current cycle is completed, a new cycle is started (fresh toss, fresh
 * XI assignments, new cycle ID) and its first ball is bowled in the same step.
 * Sequence numbers continue from the previous cycle.
 */
export async function stepMatchOnce(publicId: string, options: StepOptions = {}): Promise<StepResult> {
  const now = options.now ?? new Date();
  const lockKey = `krikbuzz:match:${publicId}`;

  const { result, publishQueue } = await prisma.$transaction(
    async (tx) => {
      // pg_advisory_xact_lock returns void, so wrap it in a sub-select to get a row Prisma can deserialize.
      await tx.$queryRaw`SELECT 1 AS locked FROM (SELECT pg_advisory_xact_lock(hashtextextended(${lockKey}, 0))) AS lock`;

      const match = await tx.match.findUnique({
        where: { publicId },
        include: {
          currentCycle: true,
          homeTeam: { include: { players: true } },
          awayTeam: { include: { players: true } },
        },
      });
      if (!match) throw new DomainError('MATCH_NOT_FOUND', `Match "${publicId}" was not found`, 404);
      if (match.status === 'ABANDONED') {
        throw new DomainError('MATCH_NOT_SIMULATABLE', 'Abandoned matches cannot be simulated', 409);
      }
      if (match.publicId !== 'demo' && match.status === 'COMPLETED') {
        throw new DomainError(
          'MATCH_NOT_SIMULATABLE',
          'This match is complete. Only the demo match starts new cycles automatically.',
          409,
        );
      }

      if (options.idempotencyKey) {
        const existing = await tx.ball.findUnique({ where: { idempotencyKey: options.idempotencyKey } });
        if (existing) {
          if (existing.matchId !== match.id) {
            throw new DomainError('IDEMPOTENCY_KEY_CONFLICT', 'This idempotency key belongs to another match', 409);
          }
          const existingCycle = await tx.matchCycle.findUniqueOrThrow({ where: { id: existing.cycleId } });
          return {
            result: buildIdempotentResult(
              existing,
              match.publicId,
              existingCycle,
              toPublicStatus(match.status),
              match.lastSeq,
            ),
            publishQueue: [] as SimulationEventPayload[],
          };
        }
      }

      const publishQueue: SimulationEventPayload[] = [];
      const requiredBowlers = Math.ceil(match.oversPerInnings / match.maxOversPerBowler);

      // ---------------------------------------------------------------
      // Start a cycle if there is none, or if the previous cycle finished.
      // ---------------------------------------------------------------
      let cycle = match.currentCycle;
      let storedState = cycle ? (cycle.state as unknown as MatchState) : null;
      let cycleStarted = false;
      let cycleNumber: number;

      if (!cycle || !storedState || cycle.status === 'COMPLETED' || storedState.status === 'COMPLETED') {
        const latest = await tx.matchCycle.findFirst({
          where: { matchId: match.id },
          orderBy: { cycleNumber: 'desc' },
          select: { cycleNumber: true },
        });
        cycleNumber = (latest?.cycleNumber ?? 0) + 1;
        let homeXI;
        let awayXI;
        try {
          homeXI = selectPlayingXI(match.homeTeam, requiredBowlers);
          awayXI = selectPlayingXI(match.awayTeam, requiredBowlers);
        } catch (error) {
          throw new DomainError(
            'INVALID_SQUAD',
            error instanceof Error ? error.message : 'A team cannot field a valid XI',
            409,
          );
        }
        const seed = randomInt(1, 2 ** 31 - 1);
        const newState = createInitialMatchState({
          matchId: match.publicId,
          cycleId: newCycleId(),
          cycleNumber,
          teams: [homeXI.engineTeam, awayXI.engineTeam],
          format: {
            name: match.format,
            oversPerInnings: match.oversPerInnings,
            maxOversPerBowler: match.maxOversPerBowler,
          },
          seed,
          startedAt: now.toISOString(),
        });
        const newCycle = await tx.matchCycle.create({
          data: {
            id: newState.cycleId,
            matchId: match.id,
            cycleNumber,
            status: 'LIVE',
            venue: match.venue,
            tossWinnerTeamId: newState.toss.winnerTeamId,
            tossDecision: newState.toss.decision,
            // The first delivery of this cycle is allocated sequence match.lastSeq + 1 below.
            firstSeq: match.lastSeq + 1,
            lastSeq: match.lastSeq,
            rngSeed: seed,
            state: newState as unknown as Prisma.InputJsonValue,
            startedAt: now,
            createdAt: now,
          },
        });

        const xiSelections: Array<[string, typeof homeXI]> = [
          [match.homeTeamId, homeXI],
          [match.awayTeamId, awayXI],
        ];
        for (const [teamId, xi] of xiSelections) {
          await tx.matchPlayer.createMany({
            data: xi.players.map((selection) => ({
              matchId: match.id,
              cycleId: newCycle.id,
              teamId,
              playerId: selection.player.id,
              battingOrder: selection.battingOrder,
              isCaptain: selection.isCaptain,
              isWicketkeeper: selection.isWicketkeeper,
              isPlayingXI: true,
            })),
          });
        }

        const startEvents = buildCycleStartEvents(newState);
        await insertEvents(tx, match.id, newCycle.id, match.lastSeq, startEvents, now);
        await tx.matchSnapshot.create({
          data: {
            matchId: match.id,
            cycleId: newCycle.id,
            seq: match.lastSeq,
            inningsNumber: 1,
            reason: 'CYCLE_START',
            state: newState as unknown as Prisma.InputJsonValue,
            createdAt: now,
          },
        });
        await createInningsRows(tx, match.id, newCycle.id, newState.innings[0]!, now);
        await tx.match.update({
          where: { id: match.id },
          data: {
            currentCycleId: newCycle.id,
            status: 'LIVE',
            tossWinnerTeamId: newState.toss.winnerTeamId,
            tossDecision: newState.toss.decision,
            currentInningsNumber: 1,
            battingTeamId: newState.innings[0]!.battingTeamId,
            bowlingTeamId: newState.innings[0]!.bowlingTeamId,
            target: null,
            resultType: null,
            resultSummary: null,
            winnerTeamId: null,
            marginRuns: null,
            marginWickets: null,
            marginBalls: null,
          },
        });

        const cycleOutboxId = newOutboxId();
        const cyclePayload: SimulationEventPayload = {
          outboxEventId: cycleOutboxId,
          type: 'cycle.started',
          matchId: match.publicId,
          cycleId: newCycle.id,
          cycleNumber,
          seq: match.lastSeq,
          status: 'live',
          timestamp: now.toISOString(),
        };
        await tx.outboxEvent.create({
          data: {
            id: cycleOutboxId,
            aggregateType: 'match',
            aggregateId: match.publicId,
            eventType: 'cycle.started',
            payload: cyclePayload as unknown as Prisma.InputJsonValue,
            createdAt: now,
          },
        });
        publishQueue.push(cyclePayload);

        cycle = newCycle;
        storedState = newState;
        cycleStarted = true;
      } else {
        cycleNumber = cycle.cycleNumber;
      }

      // ---------------------------------------------------------------
      // Advance the engine by one delivery.
      // ---------------------------------------------------------------
      const step = stepMatch(storedState, now.toISOString());
      const newState = step.state;
      const engineBall = step.ball;
      const inningsState = newState.innings[engineBall.inningsNumber - 1]!;

      const { lastSeq: seq } = await tx.match.update({
        where: { id: match.id },
        data: { lastSeq: { increment: 1 } },
        select: { lastSeq: true },
      });

      // New innings rows (second innings) are created before ball aggregates are written.
      let inningsRow = await tx.innings.findUnique({
        where: { cycleId_inningsNumber: { cycleId: cycle.id, inningsNumber: engineBall.inningsNumber } },
        select: { id: true },
      });
      if (!inningsRow) {
        inningsRow = await createInningsRows(tx, match.id, cycle.id, inningsState, now);
      }

      const ball = await tx.ball.create({
        data: {
          matchId: match.id,
          cycleId: cycle.id,
          inningsId: inningsRow.id,
          inningsNumber: engineBall.inningsNumber,
          seq,
          over: engineBall.over,
          ballInOver: engineBall.ballInOver,
          legalBall: engineBall.legalBall,
          batterId: engineBall.batterId,
          nonStrikerId: engineBall.nonStrikerId,
          bowlerId: engineBall.bowlerId,
          batRuns: engineBall.batRuns,
          extraRuns: engineBall.extraRuns,
          extraType: engineBall.extraType,
          totalRuns: engineBall.totalRuns,
          eventType: engineBall.eventType,
          isWicket: engineBall.isWicket,
          dismissalType: engineBall.dismissalType,
          dismissedPlayerId: engineBall.dismissedPlayerId,
          fielderId: engineBall.fielderId,
          isFreeHit: engineBall.isFreeHit,
          scoreRuns: engineBall.scoreRuns,
          scoreWickets: engineBall.scoreWickets,
          scoreOvers: engineBall.scoreOvers,
          idempotencyKey: options.idempotencyKey ?? null,
          timestamp: now,
          createdAt: now,
        },
      });

      // Settlement shares the delivery commit, including during Redis outages.
      const scope = { cycleId: cycle.id, innings: ball.inningsNumber, over: ball.over };
      await tx.prediction.updateMany({
        where: { ...scope, status: 'PENDING' }, data: { status: 'LOCKED' },
      });
      if (ball.legalBall && inningsState.legalBalls % 6 === 0) {
        const totals = await tx.ball.aggregate({
          where: { inningsId: ball.inningsId, over: ball.over }, _sum: { totalRuns: true },
        });
        const actualRuns = totals._sum.totalRuns ?? 0;
        const buckets = ['BUCKET_0_5', 'BUCKET_6_10', 'BUCKET_11_PLUS'] as const;
        const index = actualRuns <= 5 ? 0 : actualRuns <= 10 ? 1 : 2;
        for (const [i, bucket] of buckets.entries()) {
          await tx.prediction.updateMany({
            where: { ...scope, bucket, status: 'LOCKED' },
            data: { status: 'SETTLED', actualRuns, actualBucket: buckets[index],
              points: i === index ? 10 : Math.abs(i - index) === 1 ? 3 : 0, settledAt: now },
          });
        }
      }
      if (inningsState.status === 'COMPLETED') {
        await tx.prediction.updateMany({
          where: { cycleId: cycle.id, innings: ball.inningsNumber, status: { in: ['LOCKED', 'PENDING'] } },
          data: { status: 'CANCELLED', settledAt: now },
        });
      }

      await tx.innings.update({
        where: { id: inningsRow.id },
        data: {
          totalRuns: inningsState.totalRuns,
          wickets: inningsState.wickets,
          legalBalls: inningsState.legalBalls,
          wides: inningsState.extras.wides,
          noBalls: inningsState.extras.noBalls,
          byes: inningsState.extras.byes,
          legByes: inningsState.extras.legByes,
          status: inningsState.status === 'COMPLETED' ? 'COMPLETED' : 'IN_PROGRESS',
          endReason: inningsState.endReason,
          completedAt: inningsState.completedAt ? new Date(inningsState.completedAt) : null,
        },
      });

      // Batting aggregates: striker, non-striker, dismissed batter, new batter.
      const batterIds = new Set<string>([engineBall.batterId, engineBall.nonStrikerId]);
      if (engineBall.dismissedPlayerId) batterIds.add(engineBall.dismissedPlayerId);
      if (inningsState.strikerId) batterIds.add(inningsState.strikerId);
      if (inningsState.nonStrikerId) batterIds.add(inningsState.nonStrikerId);
      for (const playerId of batterIds) {
        const stats = inningsState.batting[playerId];
        if (!stats) continue;
        const values = {
          battingPosition: stats.battingPosition,
          runs: stats.runs,
          balls: stats.balls,
          fours: stats.fours,
          sixes: stats.sixes,
          status: stats.status,
          dismissalType: stats.dismissalType,
          dismissedByBowlerId: stats.dismissedByBowlerId,
          fielderId: stats.fielderId,
        };
        await tx.battingStatistics.upsert({
          where: { inningsId_playerId: { inningsId: inningsRow.id, playerId } },
          create: {
            matchId: match.id,
            cycleId: cycle.id,
            inningsId: inningsRow.id,
            inningsNumber: inningsState.number,
            playerId,
            teamId: inningsState.battingTeamId,
            ...values,
            createdAt: now,
          },
          update: values,
        });
      }

      // Bowling aggregate for the bowler of this delivery.
      const bowling = inningsState.bowling[engineBall.bowlerId];
      if (bowling) {
        const values = {
          legalBalls: bowling.legalBalls,
          maidens: bowling.maidens,
          runsConceded: bowling.runsConceded,
          wickets: bowling.wickets,
          wides: bowling.wides,
          noBalls: bowling.noBalls,
        };
        await tx.bowlingStatistics.upsert({
          where: { inningsId_playerId: { inningsId: inningsRow.id, playerId: engineBall.bowlerId } },
          create: {
            matchId: match.id,
            cycleId: cycle.id,
            inningsId: inningsRow.id,
            inningsNumber: inningsState.number,
            playerId: engineBall.bowlerId,
            teamId: inningsState.bowlingTeamId,
            ...values,
            createdAt: now,
          },
          update: values,
        });
      }

      // Partnerships: the latest two can change on any delivery.
      const partnerships = inningsState.partnerships.slice(Math.max(0, inningsState.partnerships.length - 2));
      for (const partnership of partnerships) {
        await tx.partnership.upsert({
          where: {
            inningsId_wicketNumber: { inningsId: inningsRow.id, wicketNumber: partnership.wicketNumber },
          },
          create: {
            matchId: match.id,
            cycleId: cycle.id,
            inningsId: inningsRow.id,
            inningsNumber: inningsState.number,
            wicketNumber: partnership.wicketNumber,
            batter1Id: partnership.batter1Id,
            batter2Id: partnership.batter2Id,
            runs: partnership.runs,
            balls: partnership.balls,
            unbroken: partnership.unbroken,
            startScore: partnership.startScore,
            createdAt: now,
            updatedAt: now,
          },
          update: {
            batter1Id: partnership.batter1Id,
            batter2Id: partnership.batter2Id,
            runs: partnership.runs,
            balls: partnership.balls,
            unbroken: partnership.unbroken,
          },
        });
      }

      await insertEvents(tx, match.id, cycle.id, seq, step.events, now);

      const snapshotReason = engineBall.matchCompleted
        ? 'MATCH_COMPLETE'
        : engineBall.inningsCompleted
          ? 'INNINGS_END'
          : engineBall.overCompleted
            ? 'OVER_END'
            : null;
      if (snapshotReason) {
        await tx.matchSnapshot.create({
          data: {
            matchId: match.id,
            cycleId: cycle.id,
            seq,
            inningsNumber: engineBall.inningsNumber,
            reason: snapshotReason,
            state: newState as unknown as Prisma.InputJsonValue,
            createdAt: now,
          },
        });
      }

      const dbCycleStatus = cycleStatusToDb(newState.status);
      await tx.matchCycle.update({
        where: { id: cycle.id },
        data: {
          status: dbCycleStatus,
          state: newState as unknown as Prisma.InputJsonValue,
          lastSeq: seq,
          completedAt: newState.completedAt ? new Date(newState.completedAt) : null,
          resultType: newState.result?.resultType ?? null,
          resultSummary: newState.result?.summary ?? null,
          winnerTeamId: newState.result?.winnerTeamId ?? null,
          marginRuns: newState.result?.marginRuns ?? null,
          marginWickets: newState.result?.marginWickets ?? null,
          marginBalls: newState.result?.ballsRemaining ?? null,
        },
      });

      const activeInnings = newState.innings[newState.currentInningsIndex]!;
      const publicStatus = toPublicStatus(newState.status);
      await tx.match.update({
        where: { id: match.id },
        data: {
          status: dbCycleStatus,
          currentInningsNumber: newState.currentInningsIndex + 1,
          battingTeamId: activeInnings.battingTeamId,
          bowlingTeamId: activeInnings.bowlingTeamId,
          target: newState.innings[1]?.target ?? null,
          lastBallAt: now,
          ...(newState.result
            ? {
                resultType: newState.result.resultType,
                resultSummary: newState.result.summary,
                winnerTeamId: newState.result.winnerTeamId,
                marginRuns: newState.result.marginRuns,
                marginWickets: newState.result.marginWickets,
                marginBalls: newState.result.ballsRemaining,
              }
            : {}),
        },
      });

      const ballDto = toBallDto(ball);
      const ballOutboxId = newOutboxId();
      const ballPayload: SimulationEventPayload = {
        outboxEventId: ballOutboxId,
        type: 'ball.created',
        matchId: match.publicId,
        cycleId: cycle.id,
        cycleNumber,
        seq,
        status: publicStatus,
        ball: ballDto,
        timestamp: now.toISOString(),
      };
      await tx.outboxEvent.create({
        data: {
          id: ballOutboxId,
          aggregateType: 'match',
          aggregateId: match.publicId,
          eventType: 'ball.created',
          payload: ballPayload as unknown as Prisma.InputJsonValue,
          createdAt: now,
        },
      });
      publishQueue.push(ballPayload);

      if (newState.result) {
        const completedOutboxId = newOutboxId();
        const completedPayload: SimulationEventPayload = {
          outboxEventId: completedOutboxId,
          type: 'match.completed',
          matchId: match.publicId,
          cycleId: cycle.id,
          cycleNumber,
          seq,
          status: 'completed',
          result: {
            resultType: newState.result.resultType,
            winnerTeamId: newState.result.winnerTeamId,
            summary: newState.result.summary,
          },
          timestamp: now.toISOString(),
        };
        await tx.outboxEvent.create({
          data: {
            id: completedOutboxId,
            aggregateType: 'match',
            aggregateId: match.publicId,
            eventType: 'match.completed',
            payload: completedPayload as unknown as Prisma.InputJsonValue,
            createdAt: now,
          },
        });
        publishQueue.push(completedPayload);
      }

      const result: StepResult = {
        matchId: match.publicId,
        cycleId: cycle.id,
        cycleNumber,
        cycleStarted,
        seq,
        ball: ballDto,
        inningsNumber: engineBall.inningsNumber,
        lastSeq: seq,
        matchStatus: publicStatus,
        cycleStatus: cycleStatusToPublic(newState.status),
        events: step.events.map((event) => ({
          type: event.type,
          title: event.title,
          description: event.description,
          inningsNumber: event.inningsNumber,
        })),
        result: newState.result
          ? {
              resultType: newState.result.resultType,
              winnerTeamId: newState.result.winnerTeamId,
              summary: newState.result.summary,
            }
          : null,
        idempotent: false,
      };

      return { result, publishQueue };
    },
    { maxWait: 10_000, timeout: 20_000 },
  );

  // Best-effort publication after commit. Outbox rows stay durable either way.
  for (const event of publishQueue) {
    try {
      if (options.publish) await options.publish(event);
      await prisma.outboxEvent
        .update({ where: { id: event.outboxEventId }, data: { publishedAt: new Date() } })
        .catch(() => undefined);
    } catch (error) {
      await prisma.outboxEvent
        .update({
          where: { id: event.outboxEventId },
          data: {
            attempts: { increment: 1 },
            lastError: error instanceof Error ? error.message.slice(0, 500) : 'publish failed',
          },
        })
        .catch(() => undefined);
    }
  }

  return result;
}

/** Describe the over label for a delivery (e.g. 5.4) using cricket notation. */
export function ballOversLabel(legalBalls: number, legalBall: boolean): string {
  const base = formatOvers(legalBalls);
  return legalBall ? base : `${base} (extra)`;
}
