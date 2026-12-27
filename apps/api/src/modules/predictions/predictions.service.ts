import { prisma } from '@krikbuzz/database';
import { DomainError } from '@krikbuzz/database';
import { redisService } from '../../services/redis';

type Bucket = '0-5' | '6-10' | '11+';

function bucketToEnum(b: Bucket): 'BUCKET_0_5' | 'BUCKET_6_10' | 'BUCKET_11_PLUS' {
  if (b === '0-5') return 'BUCKET_0_5';
  if (b === '6-10') return 'BUCKET_6_10';
  return 'BUCKET_11_PLUS';
}
function enumToBucket(e: string): Bucket {
  if (e === 'BUCKET_0_5') return '0-5';
  if (e === 'BUCKET_6_10') return '6-10';
  return '11+';
}

function actualBucket(runs: number): Bucket {
  if (runs <= 5) return '0-5';
  if (runs <= 10) return '6-10';
  return '11+';
}

function adjacent(a: Bucket, b: Bucket): boolean {
  const order = ['0-5', '6-10', '11+'];
  return Math.abs(order.indexOf(a) - order.indexOf(b)) === 1;
}

function pointsFor(pred: Bucket, actual: Bucket): number {
  if (pred === actual) return 10;
  if (adjacent(pred, actual)) return 3;
  return 0;
}

async function resolveMatch(identifier: string) {
  const m = await prisma.match.findFirst({ where: { OR: [{ publicId: identifier }, { id: identifier }] } });
  if (!m) throw new DomainError('MATCH_NOT_FOUND', 'Match not found', 404);
  return m;
}

export async function submitPrediction(matchId: string, userId: string, innings: number, over: number, bucket: Bucket, cycleId?: string) {
  const match = await resolveMatch(matchId);
  return prisma.$transaction(async tx => {
  const lockKey = 'krikbuzz:match:' + match.publicId;
  await tx.$queryRaw`SELECT 1 FROM (SELECT pg_advisory_xact_lock(hashtextextended(${lockKey}, 0))) AS lock`;
  const cycle = cycleId
    ? await tx.matchCycle.findFirst({ where: { id: cycleId, matchId: match.id } })
    : await tx.matchCycle.findFirst({ where: { matchId: match.id, status: 'LIVE' }, orderBy: { cycleNumber: 'desc' } });
  if (!cycle || cycle.status !== 'LIVE') throw new DomainError('NO_LIVE_CYCLE', 'No live cycle', 409);
  const state = cycle.state as any;
  const inningsState = state.innings?.[innings - 1];
  if (!inningsState || inningsState.status !== 'IN_PROGRESS') {
    throw new DomainError('INNINGS_NOT_ACTIVE', 'Innings not active', 409);
  }
  const legalBalls = inningsState.legalBalls ?? 0;
  // determine if over is open
  let openOver: number;
  if (legalBalls % 6 === 0 && !(await tx.ball.findFirst({
    where: { cycleId: cycle.id, inningsNumber: innings, over: legalBalls / 6 + 1 },
    select: { id: true },
  }))) {
    openOver = Math.floor(legalBalls / 6) + 1;
  } else {
    openOver = Math.floor(legalBalls / 6) + 2;
  }
  const maxOvers = match.oversPerInnings;
  if (openOver > maxOvers) throw new DomainError('NO_OPEN_OVER', 'No open over', 409);
  if (over !== openOver) {
    throw new DomainError('INVALID_OVER', `Predictions only accepted for over ${openOver}`, 409);
  }
  // Lock on first committed delivery of the over, including wides and no-balls.
  const deliveredInOver = await tx.ball.count({
    where: { cycleId: cycle.id, inningsNumber: innings, over },
  });
  if (deliveredInOver > 0) {
    throw new DomainError('OVER_LOCKED', 'Over already started', 409);
  }
  const overStartLegal = (over - 1) * 6;
  if (legalBalls > overStartLegal) {
    throw new DomainError('OVER_LOCKED', 'Over already started', 409);
  }

  try {
    const pred = await tx.prediction.create({
      data: {
        matchId: match.id,
        cycleId: cycle.id,
        userId,
        innings,
        over,
        bucket: bucketToEnum(bucket),
        status: 'PENDING',
      },
    });
    return { predictionId: pred.id, matchId: match.publicId, cycleId: cycle.id, innings, over, bucket, status: 'accepted' };
  } catch (e: any) {
    if (e?.code === 'P2002') throw new DomainError('DUPLICATE_PREDICTION', 'Already predicted this over', 409);
    throw e;
  }
  });
}

export async function settleOver(matchId: string, cycleId: string, innings: number, over: number) {
  // compute actual runs in that over from balls
  const balls = await prisma.ball.findMany({
    where: { cycleId, inningsNumber: innings, over },
    orderBy: { seq: 'asc' },
  });
  if (balls.length === 0) return;
  if (balls.filter(b => b.legalBall).length !== 6) return;
  const actualRuns = balls.reduce((s, b) => s + (b.totalRuns || 0), 0);
  const actual = actualBucket(actualRuns);
  const preds = await prisma.prediction.findMany({
    where: { cycleId, innings, over, status: { in: ['PENDING', 'LOCKED'] } },
  });

  for (const p of preds) {
    const pts = pointsFor(enumToBucket(p.bucket), actual);
    await prisma.prediction.updateMany({
      where: { id: p.id, status: { in: ['PENDING', 'LOCKED'] } },
      data: { status: 'SETTLED', points: pts, actualRuns, actualBucket: bucketToEnum(actual) as any, settledAt: new Date() },
    });
  }
  // broadcast leaderboard update
  await redisService.publish(`krikbuzz:events:match:${matchId}`, { type: 'leaderboard.updated', matchId });
}

export async function getLeaderboard(matchId: string, cycleId?: string) {
  const match = await resolveMatch(matchId);
  const cycle = cycleId
    ? await prisma.matchCycle.findFirst({ where: { id: cycleId, matchId: match.id } })
    : await prisma.matchCycle.findFirst({ where: { matchId: match.id }, orderBy: { cycleNumber: 'desc' } });
  if (!cycle) return { entries: [], total: 0 };
  // aggregate per user
  const preds = await prisma.prediction.findMany({ where: { cycleId: cycle.id, status: 'SETTLED' }, orderBy: [{ innings: 'asc' }, { over: 'asc' }] });
  const map = new Map<string, { userId: string; points: number; correct: number; total: number; streak: number }>();
  for (const p of preds) {
    const e = map.get(p.userId) || { userId: p.userId, points: 0, correct: 0, total: 0, streak: 0 };
    e.points += p.points;
    e.total += 1;
    e.streak = p.points === 10 ? e.streak + 1 : 0;
    if (p.points === 10) e.correct += 1;
    map.set(p.userId, e);
  }
  const userIds = [...map.keys()];
  const users = userIds.length ? await prisma.user.findMany({ where: { id: { in: userIds } }, select: { id: true, name: true, email: true } }) : [];
  const nameMap = new Map(users.map((u) => [u.id, u.name]));
  const entries = [...map.values()]
    .map((e) => ({
      userId: e.userId,
      displayName: nameMap.get(e.userId) || 'Fan',
      totalPoints: e.points,
      correct: e.correct,
      total: e.total,
      accuracy: e.total > 0 ? Math.round((e.correct / e.total) * 100) : 0,
    }))
    .sort((a, b) => b.totalPoints - a.totalPoints || b.correct - a.correct || a.displayName.localeCompare(b.displayName))
    .map((e, i) => ({ rank: i + 1, ...e }));
  return { matchId: match.publicId, cycleId: cycle.id, entries };
}

export async function getUserPredictionStats(matchId: string, userId: string) {
  const match = await resolveMatch(matchId);
  const cycle = await prisma.matchCycle.findFirst({ where: { matchId: match.id }, orderBy: { cycleNumber: 'desc' } });
  if (!cycle) return { points: 0, correct: 0, total: 0, settled: 0, accuracy: 0, currentStreak: 0, rank: null, history: [] };
  const preds = await prisma.prediction.findMany({
    where: { cycleId: cycle.id, userId },
    orderBy: [{ innings: 'asc' }, { over: 'asc' }],
  });
  const points = preds.reduce((s, p) => s + p.points, 0);
  const settled = preds.filter((p) => p.status === 'SETTLED');
  const correct = settled.filter((p) => p.points === 10).length;
  const total = preds.length;
  let currentStreak = 0;
  for (let i = settled.length - 1; i >= 0; i -= 1) {
    if (settled[i]!.points === 10) currentStreak += 1;
    else break;
  }
  // Current ranking from the same aggregation used by the leaderboard.
  let rank: number | null = null;
  try {
    const board = await getLeaderboard(matchId, cycle.id);
    const entry = (board.entries as any[]).find((e) => e.userId === userId);
    rank = entry ? entry.rank : null;
  } catch {
    rank = null;
  }
  const history = preds.map((p) => ({
    id: p.id,
    innings: p.innings,
    over: p.over,
    bucket: enumToBucket(p.bucket),
    status: p.status,
    points: p.points,
    actualRuns: p.actualRuns,
    actualBucket: p.actualBucket ? enumToBucket(p.actualBucket) : null,
  }));
  return {
    points,
    correct,
    total,
    settled: settled.length,
    accuracy: settled.length > 0 ? Math.round((correct / settled.length) * 100) : 0,
    currentStreak,
    rank,
    history,
  };
}
