import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import type { Express } from 'express';
import { createApp } from '../../apps/api/src/app';
import { deriveInningsFromBalls, stepMatch, type DerivedBallInput, type MatchState } from '@krikbuzz/cricket-engine';
import { DomainError, prisma, stepMatchOnce, type StepResult } from '@krikbuzz/database';
import { disconnectTestDatabase, resetDatabase, seedBaseFixtures } from '../helpers/fixtures';

let app: Express;

beforeAll(() => {
  app = createApp();
});

beforeEach(async () => {
  await resetDatabase();
  await seedBaseFixtures();
});

process.on('beforeExit', () => {
  void disconnectTestDatabase();
});

function toDerivedInput(ball: {
  seq: number;
  inningsNumber: number;
  over: number;
  ballInOver: number;
  legalBall: boolean;
  batterId: string;
  nonStrikerId: string;
  bowlerId: string;
  batRuns: number;
  extraRuns: number;
  extraType: 'WIDE' | 'NO_BALL' | 'BYE' | 'LEG_BYE' | null;
  totalRuns: number;
  isWicket: boolean;
  dismissalType: 'BOWLED' | 'CAUGHT' | 'LBW' | 'STUMPED' | 'RUN_OUT' | null;
  dismissedPlayerId: string | null;
  scoreRuns: number;
  scoreWickets: number;
  scoreOvers: string;
}): DerivedBallInput {
  return {
    seq: ball.seq,
    inningsNumber: ball.inningsNumber,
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
    isWicket: ball.isWicket,
    dismissalType: ball.dismissalType,
    dismissedPlayerId: ball.dismissedPlayerId,
    scoreRuns: ball.scoreRuns,
    scoreWickets: ball.scoreWickets,
    scoreOvers: ball.scoreOvers,
  };
}

async function playToCompletion(publicId: string, limit = 120): Promise<StepResult[]> {
  const steps: StepResult[] = [];
  for (let index = 0; index < limit; index += 1) {
    const step = await stepMatchOnce(publicId, {
      now: new Date(Date.parse('2026-03-01T09:00:00.000Z') + index * 2500),
    });
    steps.push(step);
    if (step.result || step.matchStatus === 'completed') break;
  }
  return steps;
}

describe('simulation — transactional delivery persistence', () => {
  it('creates a cycle, persists deliveries and increments the sequence atomically', async () => {
    const now = new Date('2026-02-01T10:00:00.000Z');
    const first = await stepMatchOnce('demo', { now });

    expect(first.matchId).toBe('demo');
    expect(first.seq).toBe(1);
    expect(first.lastSeq).toBe(1);
    expect(first.cycleNumber).toBe(1);
    expect(first.cycleStarted).toBe(true);
    expect(first.matchStatus).toBe('live');
    expect(first.idempotent).toBe(false);
    expect(first.ball.seq).toBe(1);
    expect(first.ball.innings).toBe(1);
    expect(first.ball.over).toBe(1);
    expect(first.ball.ballInOver).toBe(1);
    expect(first.ball.timestamp).toBe(now.toISOString());

    const second = await stepMatchOnce('demo', { now: new Date(now.getTime() + 2500) });
    expect(second.seq).toBe(2);
    expect(second.lastSeq).toBe(2);
    expect(second.cycleStarted).toBe(false);
    expect(second.cycleId).toBe(first.cycleId);

    const match = await prisma.match.findUniqueOrThrow({
      where: { publicId: 'demo' },
      include: {
        cycles: true,
        balls: { orderBy: { seq: 'asc' } },
        innings: { orderBy: { inningsNumber: 'asc' } },
        snapshots: true,
        events: true,
      },
    });
    expect(match.lastSeq).toBe(2);
    expect(match.status).toBe('LIVE');
    expect(match.currentCycleId).toBe(first.cycleId);
    expect(match.cycles).toHaveLength(1);
    expect(match.balls.map((ball) => ball.seq)).toEqual([1, 2]);
    expect(match.innings).toHaveLength(1);
    expect(match.innings[0]!.legalBalls + match.balls.filter((ball) => !ball.legalBall).length).toBeGreaterThan(0);
    expect(match.snapshots.length).toBeGreaterThan(0);
    expect(match.events.length).toBeGreaterThan(0);

    // The persisted engine state and the persisted aggregates agree with the ball history.
    const cycle = match.cycles[0]!;
    const state = cycle.state as unknown as MatchState;
    const secondBall = match.balls[1]!;
    expect(state.innings[0]!.totalRuns).toBe(secondBall.scoreRuns);
    expect(state.innings[0]!.wickets).toBe(secondBall.scoreWickets);
    expect(state.innings[0]!.legalBalls).toBe(match.innings[0]!.legalBalls);
    expect(match.innings[0]!.totalRuns).toBe(match.balls.reduce((sum, ball) => sum + ball.totalRuns, 0));
    expect(cycle.lastSeq).toBe(2);
    expect(match.balls[0]!.cycleId).toBe(cycle.id);
  });

  it('allocates distinct, gap-free sequence numbers under concurrent simulation steps', async () => {
    const results = await Promise.all(
      Array.from({ length: 8 }, (_, index) =>
        stepMatchOnce('demo', { now: new Date(Date.parse('2026-02-01T11:00:00.000Z') + index * 2500) }),
      ),
    );

    const seqs = results.map((result) => result.seq).sort((a, b) => a - b);
    expect(seqs).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(new Set(results.map((result) => result.ball.id)).size).toBe(8);
    expect(results.filter((result) => result.cycleStarted)).toHaveLength(1);
    expect(new Set(results.map((result) => result.cycleId)).size).toBe(1);

    const match = await prisma.match.findUniqueOrThrow({
      where: { publicId: 'demo' },
      include: { balls: true, cycles: true },
    });
    expect(match.lastSeq).toBe(8);
    expect(match.cycles).toHaveLength(1);
    expect(match.balls.map((ball) => ball.seq).sort((a, b) => a - b)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);

    // The engine state after all concurrent steps matches the last delivery.
    const state = match.cycles[0]!.state as unknown as MatchState;
    const lastBall = match.balls.find((ball) => ball.seq === 8)!;
    expect(state.innings[0]!.totalRuns).toBe(lastBall.scoreRuns);
    expect(state.innings[0]!.legalBalls).toBe(
      match.innings ? match.innings[0]!.legalBalls : state.innings[0]!.legalBalls,
    );
  });

  it('does not duplicate a delivery when the same idempotency key is retried, and rejects keys used on another match', async () => {
    const key = 'idem-demo-key-0001';
    const first = await stepMatchOnce('demo', { idempotencyKey: key });
    expect(first.idempotent).toBe(false);
    expect(first.seq).toBe(1);

    const retry = await stepMatchOnce('demo', { idempotencyKey: key });
    expect(retry.idempotent).toBe(true);
    expect(retry.seq).toBe(1);
    expect(retry.ball.id).toBe(first.ball.id);
    expect(retry.lastSeq).toBe(1);
    expect(await prisma.ball.count()).toBe(1);
    expect((await prisma.match.findUniqueOrThrow({ where: { publicId: 'demo' } })).lastSeq).toBe(1);

    // The same key against a different match is rejected and writes nothing.
    await expect(stepMatchOnce('short', { idempotencyKey: key })).rejects.toMatchObject({
      code: 'IDEMPOTENCY_KEY_CONFLICT',
      statusCode: 409,
    });
    const short = await prisma.match.findUniqueOrThrow({
      where: { publicId: 'short' },
      include: { cycles: true, balls: true },
    });
    expect(short.cycles).toHaveLength(0);
    expect(short.balls).toHaveLength(0);
    expect(short.lastSeq).toBe(0);
  });
});

describe('simulation — rollback and atomicity', () => {
  it('rejects a match with an invalid squad and rolls back every write of the step', async () => {
    await expect(stepMatchOnce('invalid-squad')).rejects.toBeInstanceOf(DomainError);
    await expect(stepMatchOnce('invalid-squad')).rejects.toMatchObject({ code: 'INVALID_SQUAD', statusCode: 409 });

    const match = await prisma.match.findUniqueOrThrow({ where: { publicId: 'invalid-squad' } });
    expect(match.status).toBe('UPCOMING');
    expect(match.lastSeq).toBe(0);
    expect(match.currentCycleId).toBeNull();

    expect(await prisma.matchCycle.count({ where: { matchId: match.id } })).toBe(0);
    expect(await prisma.ball.count({ where: { matchId: match.id } })).toBe(0);
    expect(await prisma.innings.count({ where: { matchId: match.id } })).toBe(0);
    expect(await prisma.matchPlayer.count({ where: { matchId: match.id } })).toBe(0);
    expect(await prisma.matchEvent.count({ where: { matchId: match.id } })).toBe(0);
    expect(await prisma.matchSnapshot.count({ where: { matchId: match.id } })).toBe(0);
    expect(await prisma.outboxEvent.count()).toBe(0);
  });

  it('rolls back partial writes when a database transaction fails midway', async () => {
    const before = await prisma.match.findUniqueOrThrow({ where: { publicId: 'demo' } });

    await expect(
      prisma.$transaction(async (tx) => {
        await tx.auditLog.create({ data: { action: 'test.rollback', entityType: 'match', entityId: 'demo' } });
        await tx.match.update({ where: { id: before.id }, data: { lastSeq: { increment: 50 }, status: 'LIVE' } });
        await tx.matchCycle.create({
          data: {
            id: 'rollback-cycle',
            matchId: before.id,
            cycleNumber: 99,
            venue: before.venue,
            rngSeed: 1,
            state: {},
            startedAt: new Date(),
          },
        });
        throw new Error('forced failure');
      }),
    ).rejects.toThrow('forced failure');

    const after = await prisma.match.findUniqueOrThrow({ where: { id: before.id } });
    expect(after.lastSeq).toBe(before.lastSeq);
    expect(after.status).toBe(before.status);
    expect(after.currentCycleId).toBeNull();
    expect(await prisma.auditLog.count({ where: { action: 'test.rollback' } })).toBe(0);
    expect(await prisma.matchCycle.count({ where: { matchId: before.id } })).toBe(0);
    expect(await prisma.ball.count()).toBe(0);
  });

  it('does not advance the sequence or persist anything when the match does not exist', async () => {
    await expect(stepMatchOnce('missing-match')).rejects.toMatchObject({ code: 'MATCH_NOT_FOUND', statusCode: 404 });
    expect(await prisma.ball.count()).toBe(0);
    expect(await prisma.outboxEvent.count()).toBe(0);
  });
});

describe('simulation — scorecard reconciliation and replay', () => {
  it('plays a short match to completion and reconciles aggregates, ball history, derivation and API responses', async () => {
    const steps = await playToCompletion('short');
    const match = await prisma.match.findUniqueOrThrow({
      where: { publicId: 'short' },
      include: {
        cycles: true,
        balls: { orderBy: { seq: 'asc' } },
        innings: { orderBy: { inningsNumber: 'asc' } },
      },
    });

    expect(match.status).toBe('COMPLETED');
    expect(match.resultType).not.toBeNull();
    expect(match.resultSummary).toBeTruthy();
    if (match.resultType === 'TIE') {
      expect(match.winnerTeamId).toBeNull();
      expect(match.resultSummary).toMatch(/tied/i);
    } else {
      expect(match.winnerTeamId).not.toBeNull();
    }
    expect(match.cycles).toHaveLength(1);
    expect(match.cycles[0]!.status).toBe('COMPLETED');
    expect(match.innings).toHaveLength(2);
    expect(match.balls.length).toBe(steps.length);
    expect(match.balls.length).toBeGreaterThanOrEqual(12);
    expect(match.balls.map((ball) => ball.seq)).toEqual(steps.map((step) => step.seq));
    expect(steps.at(-1)!.result).not.toBeNull();
    expect(steps.at(-1)!.matchStatus).toBe('completed');

    // Cricket invariants on the finished match.
    const [first, second] = match.innings;
    expect(first!.inningsNumber).toBe(1);
    expect(second!.inningsNumber).toBe(2);
    expect(second!.target).toBe(first!.totalRuns + 1);
    expect(first!.status).toBe('COMPLETED');
    expect(second!.status).toBe('COMPLETED');
    for (const innings of match.innings) {
      expect(innings.legalBalls).toBeLessThanOrEqual(12);
      expect(innings.wickets).toBeLessThanOrEqual(10);
    }

    const derivedInputs = match.balls.map((ball) =>
      toDerivedInput({
        seq: ball.seq,
        inningsNumber: ball.inningsNumber,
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
        isWicket: ball.isWicket,
        dismissalType: ball.dismissalType,
        dismissedPlayerId: ball.dismissedPlayerId,
        scoreRuns: ball.scoreRuns,
        scoreWickets: ball.scoreWickets,
        scoreOvers: ball.scoreOvers,
      }),
    );

    for (const innings of match.innings) {
      // 1. Raw ball sums.
      const [rawRuns, rawWickets, rawLegalBalls] = await Promise.all([
        prisma.ball.aggregate({ where: { inningsId: innings.id }, _sum: { totalRuns: true } }),
        prisma.ball.count({ where: { inningsId: innings.id, isWicket: true } }),
        prisma.ball.count({ where: { inningsId: innings.id, legalBall: true } }),
      ]);
      expect(rawRuns._sum.totalRuns ?? 0).toBe(innings.totalRuns);
      expect(rawWickets).toBe(innings.wickets);
      expect(rawLegalBalls).toBe(innings.legalBalls);

      // 2. Independent derivation from the delivery history.
      const derived = deriveInningsFromBalls(derivedInputs, innings.inningsNumber);
      expect(derived.totalRuns).toBe(innings.totalRuns);
      expect(derived.wickets).toBe(innings.wickets);
      expect(derived.legalBalls).toBe(innings.legalBalls);
      expect(derived.extras).toEqual({
        wides: innings.wides,
        noBalls: innings.noBalls,
        byes: innings.byes,
        legByes: innings.legByes,
      });

      // 3. Denormalised batting / bowling statistics.
      const [batAgg, bowlAgg] = await Promise.all([
        prisma.battingStatistics.aggregate({ where: { inningsId: innings.id }, _sum: { runs: true, balls: true } }),
        prisma.bowlingStatistics.aggregate({
          where: { inningsId: innings.id },
          _sum: { legalBalls: true, runsConceded: true, wickets: true },
        }),
      ]);
      expect((batAgg._sum.runs ?? 0) + innings.wides + innings.noBalls + innings.byes + innings.legByes).toBe(
        innings.totalRuns,
      );
      const ballsFaced = match.balls.filter(
        (ball) => ball.inningsNumber === innings.inningsNumber && (ball.legalBall || ball.extraType === 'NO_BALL'),
      ).length;
      expect(batAgg._sum.balls ?? 0).toBe(ballsFaced);
      expect(bowlAgg._sum.legalBalls ?? 0).toBe(innings.legalBalls);
      const bowlerCharged = derivedInputs
        .filter((ball) => ball.inningsNumber === innings.inningsNumber)
        .reduce((sum, ball) => {
          if (ball.extraType === 'WIDE') return sum + ball.totalRuns;
          if (ball.extraType === 'NO_BALL') return sum + ball.extraRuns + ball.batRuns;
          if (ball.extraType === 'BYE' || ball.extraType === 'LEG_BYE') return sum;
          return sum + ball.batRuns;
        }, 0);
      expect(bowlAgg._sum.runsConceded ?? 0).toBe(bowlerCharged);
      expect(bowlAgg._sum.wickets ?? 0).toBe(derived.bowling.reduce((sum, bowler) => sum + bowler.wickets, 0));
    }

    // 4. API scorecard matches the database rows.
    const scorecard = await request(app).get('/api/matches/short/scorecard');
    expect(scorecard.status).toBe(200);
    expect(scorecard.body.matchId).toBe('short');
    expect(scorecard.body.matchStatus).toBe('completed');
    expect(scorecard.body.resultSummary).toBe(match.resultSummary);
    expect(scorecard.body.innings).toHaveLength(2);
    for (const apiInnings of scorecard.body.innings) {
      const row = match.innings.find((innings) => innings.inningsNumber === apiInnings.number)!;
      expect(apiInnings.totalRuns).toBe(row.totalRuns);
      expect(apiInnings.wickets).toBe(row.wickets);
      expect(apiInnings.legalBalls).toBe(row.legalBalls);
      const battingRuns = apiInnings.batting.reduce((sum: number, batter: { runs: number }) => sum + batter.runs, 0);
      expect(battingRuns).toBe(apiInnings.totalRuns - apiInnings.extras.total);
      const bowlingBalls = apiInnings.bowling.reduce(
        (sum: number, bowler: { legalBalls: number }) => sum + bowler.legalBalls,
        0,
      );
      expect(bowlingBalls).toBe(apiInnings.legalBalls);
    }

    // 5. Replay endpoint returns every delivery after `since`, ascending, without truncation.
    const all = await request(app).get('/api/matches/short/balls?since=0');
    expect(all.status).toBe(200);
    expect(all.body.balls.map((ball: { seq: number }) => ball.seq)).toEqual(match.balls.map((ball) => ball.seq));

    const since = 5;
    const tail = await request(app).get(`/api/matches/short/balls?since=${since}`);
    expect(tail.status).toBe(200);
    expect(tail.body.balls.every((ball: { seq: number }) => ball.seq > since)).toBe(true);
    expect(tail.body.balls.map((ball: { seq: number }) => ball.seq)).toEqual(
      match.balls.filter((ball) => ball.seq > since).map((ball) => ball.seq),
    );

    const none = await request(app).get(`/api/matches/short/balls?since=${match.lastSeq}`);
    expect(none.status).toBe(200);
    expect(none.body).toEqual({ balls: [] });

    // 6. Match detail and commentary reflect the completed match.
    const detail = await request(app).get('/api/matches/short');
    expect(detail.status).toBe(200);
    expect(detail.body.id).toBe('short');
    expect(detail.body.status).toBe('completed');
    expect(detail.body.result).toBeTruthy();
    expect(detail.body.lastSeq).toBe(match.lastSeq);

    const commentary = await request(app).get('/api/matches/short/commentary?limit=10');
    expect(commentary.status).toBe(200);
    expect(commentary.body.items.length).toBeGreaterThan(0);
    expect(commentary.body.items[0].seq).toBe(match.lastSeq);
    expect(commentary.body.items[0].text.length).toBeGreaterThan(0);
  });
});

describe('simulation — cycles, replay continuity and restart recovery', () => {
  it('refuses to simulate a completed non-demo match again (history is preserved)', async () => {
    const steps = await playToCompletion('short');
    expect(steps.at(-1)!.matchStatus).toBe('completed');
    const match = await prisma.match.findUniqueOrThrow({
      where: { publicId: 'short' },
      include: { cycles: true, balls: true },
    });
    expect(match.status).toBe('COMPLETED');
    const ballsBefore = match.balls.length;
    const lastSeqBefore = match.lastSeq;

    await expect(stepMatchOnce('short')).rejects.toMatchObject({ code: 'MATCH_NOT_SIMULATABLE', statusCode: 409 });

    const after = await prisma.match.findUniqueOrThrow({
      where: { publicId: 'short' },
      include: { cycles: true, balls: true },
    });
    expect(after.lastSeq).toBe(lastSeqBefore);
    expect(after.balls.length).toBe(ballsBefore);
    expect(after.cycles).toHaveLength(1);
    expect(after.cycles[0]!.status).toBe('COMPLETED');
  });

  it('starts a new cycle for the always-live demo match without resetting the sequence and keeps previous cycles', async () => {
    // Shorten only the demo match's format in the test database so a full cycle
    // completes in a few deliveries. The production code path is unchanged: the
    // demo match stays on the same publicId and continues its sequence.
    const demo = await prisma.match.findUniqueOrThrow({ where: { publicId: 'demo' } });
    await prisma.match.update({ where: { id: demo.id }, data: { oversPerInnings: 1, maxOversPerBowler: 1 } });

    const cycleOneSteps = await playToCompletion('demo', 60);
    expect(cycleOneSteps.at(-1)!.matchStatus).toBe('completed');
    const afterCycleOne = await prisma.match.findUniqueOrThrow({
      where: { publicId: 'demo' },
      include: { cycles: { orderBy: { cycleNumber: 'asc' } }, balls: true },
    });
    expect(afterCycleOne.status).toBe('COMPLETED');
    expect(afterCycleOne.cycles).toHaveLength(1);
    const firstCycle = afterCycleOne.cycles[0]!;
    const firstCycleBallCount = afterCycleOne.balls.length;
    const lastSeqBefore = afterCycleOne.lastSeq;
    expect(lastSeqBefore).toBe(cycleOneSteps.length);
    expect(firstCycle.status).toBe('COMPLETED');
    expect(firstCycle.lastSeq).toBe(lastSeqBefore);

    // The next step starts cycle 2 and bowls its first delivery in the same transaction.
    const newCycleStep = await stepMatchOnce('demo', { now: new Date('2026-03-02T09:00:00.000Z') });
    expect(newCycleStep.cycleStarted).toBe(true);
    expect(newCycleStep.cycleNumber).toBe(2);
    expect(newCycleStep.cycleId).not.toBe(firstCycle.id);
    expect(newCycleStep.seq).toBe(lastSeqBefore + 1);
    expect(newCycleStep.ball.seq).toBe(lastSeqBefore + 1);
    expect(newCycleStep.ball.cycleId).toBe(newCycleStep.cycleId);
    expect(newCycleStep.matchStatus).toBe('live');

    const match = await prisma.match.findUniqueOrThrow({
      where: { publicId: 'demo' },
      include: { cycles: { orderBy: { cycleNumber: 'asc' } }, balls: { orderBy: { seq: 'asc' } } },
    });
    expect(match.cycles).toHaveLength(2);
    // Cycle 1 is preserved intact: same id, status, sequence range and deliveries.
    expect(match.cycles[0]!.id).toBe(firstCycle.id);
    expect(match.cycles[0]!.status).toBe('COMPLETED');
    expect(match.cycles[0]!.firstSeq).toBe(firstCycle.firstSeq);
    expect(match.cycles[0]!.lastSeq).toBe(lastSeqBefore);
    expect(match.cycles[0]!.completedAt).not.toBeNull();
    expect(match.cycles[1]!.status).toBe('LIVE');
    expect(match.cycles[1]!.cycleNumber).toBe(2);
    expect(match.cycles[1]!.firstSeq).toBe(lastSeqBefore + 1);
    expect(match.cycles[1]!.lastSeq).toBe(lastSeqBefore + 1);
    expect(match.balls.filter((ball) => ball.cycleId === firstCycle.id)).toHaveLength(firstCycleBallCount);
    expect(match.balls).toHaveLength(firstCycleBallCount + 1);
    expect(match.currentCycleId).toBe(match.cycles[1]!.id);
    expect(match.status).toBe('LIVE');
    // The fresh cycle resets the score but not the sequence.
    expect(match.balls.at(-1)!.inningsNumber).toBe(1);
    // The delivery sequence advances on every delivery. Legal overs advance
    // only when the first delivery is not a wide or no-ball.
    expect(match.balls.at(-1)!.scoreOvers).toBe(newCycleStep.ball.legalBall ? '0.1' : '0.0');

    // Replay spans both cycles with strictly increasing sequence numbers and no gaps.
    const replay = await request(app).get('/api/matches/demo/balls?since=0');
    expect(replay.status).toBe(200);
    const seqs = replay.body.balls.map((ball: { seq: number }) => ball.seq);
    expect(seqs).toEqual(Array.from({ length: lastSeqBefore + 1 }, (_, index) => index + 1));
    expect(replay.body.balls.at(-1).cycleId).toBe(newCycleStep.cycleId);
    expect(replay.body.balls.at(-1).cycleNumber).toBeUndefined();
    expect(replay.body.balls.filter((ball: { cycleId: string }) => ball.cycleId === firstCycle.id)).toHaveLength(
      firstCycleBallCount,
    );

    const sinceLastOld = await request(app).get(`/api/matches/demo/balls?since=${lastSeqBefore}`);
    expect(sinceLastOld.status).toBe(200);
    expect(sinceLastOld.body.balls.map((ball: { seq: number }) => ball.seq)).toEqual([lastSeqBefore + 1]);

    // The cycles endpoint lists cycles newest first (orderBy cycleNumber desc).
    const cycles = await request(app).get('/api/matches/demo/cycles');
    expect(cycles.status).toBe(200);
    expect(cycles.body.cycles).toHaveLength(2);
    expect(cycles.body.cycles[0].cycleNumber).toBe(2);
    expect(cycles.body.cycles[1].cycleNumber).toBe(1);
    expect(cycles.body.cycles[1].id).toBe(firstCycle.id);
    expect(cycles.body.currentCycleId).toBe(newCycleStep.cycleId);
    // firstSeq is the first delivery that belongs to the cycle (inclusive); lastSeq is its latest delivery.
    expect(cycles.body.cycles[1].firstSeq).toBe(1);
    expect(cycles.body.cycles[1].lastSeq).toBe(lastSeqBefore);
    expect(cycles.body.cycles[0].firstSeq).toBe(lastSeqBefore + 1);
    expect(cycles.body.cycles[0].lastSeq).toBe(lastSeqBefore + 1);

    // The scorecard for the new current cycle shows a fresh innings 1; the old cycle is still addressable.
    const currentScorecard = await request(app).get('/api/matches/demo/scorecard');
    expect(currentScorecard.status).toBe(200);
    expect(currentScorecard.body.cycleNumber).toBe(2);
    expect(currentScorecard.body.innings).toHaveLength(1);
    expect(currentScorecard.body.innings[0].overs).toBe('0.1');
    const oldScorecard = await request(app).get(`/api/matches/demo/scorecard?cycleId=${firstCycle.id}`);
    expect(oldScorecard.status).toBe(200);
    expect(oldScorecard.body.cycleNumber).toBe(1);
    expect(oldScorecard.body.innings).toHaveLength(2);
  });

  it('recovers the exact engine state from the database after a process restart', async () => {
    for (let index = 0; index < 3; index += 1) {
      await stepMatchOnce('demo', { now: new Date(Date.parse('2026-01-10T09:00:00.000Z') + index * 2500) });
    }

    // Simulate a restart: read only what is persisted and advance the pure engine independently.
    const cycleBefore = await prisma.matchCycle.findFirstOrThrow({ where: { match: { publicId: 'demo' } } });
    const persistedState = cycleBefore.state as unknown as MatchState;
    const now = '2026-01-10T09:07:30.000Z';
    const expected = stepMatch(persistedState, now);

    // The simulator process then executes the next step from the same database state.
    const step = await stepMatchOnce('demo', { now: new Date(now) });
    expect(step.seq).toBe(4);
    expect(step.ball.seq).toBe(4);
    expect(step.ball).toMatchObject({
      innings: expected.ball.inningsNumber,
      over: expected.ball.over,
      ballInOver: expected.ball.ballInOver,
      legalBall: expected.ball.legalBall,
      batterId: expected.ball.batterId,
      nonStrikerId: expected.ball.nonStrikerId,
      bowlerId: expected.ball.bowlerId,
      batRuns: expected.ball.batRuns,
      extraRuns: expected.ball.extraRuns,
      extraType: expected.ball.extraType,
      totalRuns: expected.ball.totalRuns,
      eventType: expected.ball.eventType,
      isWicket: expected.ball.isWicket,
      dismissalType: expected.ball.dismissalType,
      dismissedPlayerId: expected.ball.dismissedPlayerId,
      isFreeHit: expected.ball.isFreeHit,
      score: {
        runs: expected.ball.scoreRuns,
        wickets: expected.ball.scoreWickets,
        overs: expected.ball.scoreOvers,
      },
    });

    const cycleAfter = await prisma.matchCycle.findUniqueOrThrow({ where: { id: cycleBefore.id } });
    const newState = cycleAfter.state as unknown as MatchState;
    expect(newState.rngState).toBe(expected.state.rngState);
    expect(newState.innings[0]!.totalRuns).toBe(expected.state.innings[0]!.totalRuns);
    expect(newState.innings[0]!.legalBalls).toBe(expected.state.innings[0]!.legalBalls);
    expect(newState.innings[0]!.strikerId).toBe(expected.state.innings[0]!.strikerId);
    expect(newState.innings[0]!.bowlerId).toBe(expected.state.innings[0]!.bowlerId);
    expect(cycleAfter.lastSeq).toBe(4);
  });
});

describe('simulation — transactional outbox', () => {
  it('keeps outbox rows durable and records publication failures and successes', async () => {
    // First step: publication fails for every event.
    await stepMatchOnce('demo', {
      now: new Date('2026-05-01T08:00:00.000Z'),
      publish: () => {
        throw new Error('redis unavailable');
      },
    });

    const failedRows = await prisma.outboxEvent.findMany({ orderBy: { createdAt: 'asc' } });
    expect(failedRows.length).toBeGreaterThanOrEqual(2);
    const failedTypes = failedRows.map((row) => row.eventType);
    expect(failedTypes).toContain('cycle.started');
    expect(failedTypes).toContain('ball.created');
    for (const row of failedRows) {
      expect(row.publishedAt).toBeNull();
      expect(row.attempts).toBe(1);
      expect(row.lastError).toContain('redis unavailable');
      expect(row.aggregateType).toBeTruthy();
      expect(row.aggregateId).toBeTruthy();
      expect(row.payload).toBeTruthy();
    }
    // The delivery itself was committed despite the publication failure.
    expect(await prisma.ball.count({ where: { match: { publicId: 'demo' } } })).toBe(1);

    // Second step: publication succeeds for the new events; old failures remain untouched.
    const delivered: string[] = [];
    await stepMatchOnce('demo', {
      now: new Date('2026-05-01T08:00:02.500Z'),
      publish: (event) => {
        delivered.push(event.type);
      },
    });
    expect(delivered.length).toBeGreaterThanOrEqual(1);
    expect(delivered).toContain('ball.created');

    const allRows = await prisma.outboxEvent.findMany({ orderBy: { createdAt: 'asc' } });
    const stillFailed = allRows.filter(
      (row) => row.id === failedRows[0]!.id || failedRows.some((failed) => failed.id === row.id),
    );
    expect(stillFailed.every((row) => row.publishedAt === null && row.lastError === 'redis unavailable')).toBe(true);

    const publishedRows = allRows.filter((row) => !failedRows.some((failed) => failed.id === row.id));
    expect(publishedRows.length).toBe(delivered.length);
    for (const row of publishedRows) {
      expect(row.publishedAt).not.toBeNull();
      expect(row.attempts).toBe(0);
      expect(row.lastError).toBeNull();
    }
  });
});
