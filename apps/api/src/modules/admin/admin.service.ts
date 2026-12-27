import { DomainError, prisma, toPublicStatus } from '@krikbuzz/database';
import type { Prisma, Team } from '@prisma/client';
import type {
  AdminDashboardDto,
  AdminSimulatorStatusDto,
  AdminSystemHealthDto,
  AuditLogDto,
  PlayerDto,
  TeamDto,
} from '@krikbuzz/contracts';
import { env, isSimulatorPauseAllowed } from '../../config/env';
import { writeAuditLog } from '../../services/audit';
import { redisService } from '../../services/redis';
import { toPlayerDto, toTeamDto } from '../matches/match.mapper';
import { getCommentaryQueue, getSummaryQueue } from '../../services/ai-queue';
import { getAIConfig, getAIStatus } from '../../services/ai';

export interface AuditActor {
  userId: string;
  ip: string | null;
  requestId: string;
}

/** Status of the always-live demo simulator and its latest persisted delivery. */
export async function getSimulatorStatus(): Promise<AdminSimulatorStatusDto> {
  const [match, control, heartbeat] = await Promise.all([
    prisma.match.findUnique({
      where: { publicId: 'demo' },
      select: {
        status: true,
        lastSeq: true,
        lastBallAt: true,
        currentCycleId: true,
        currentInningsNumber: true,
        currentCycle: { select: { id: true, cycleNumber: true } },
      },
    }),
    prisma.simulatorControl.findUnique({ where: { matchId: 'demo' } }),
    prisma.simulatorHeartbeat.findUnique({ where: { matchId: 'demo' } }),
  ]);

  const intervalMs = env.SIMULATOR_INTERVAL_MS;
  const heartbeatAge = heartbeat ? Date.now() - heartbeat.lastTickAt.getTime() : Number.POSITIVE_INFINITY;
  const heartbeatFresh = heartbeatAge < Math.max(intervalMs * 3 + 1000, 9000);

  return {
    matchId: 'demo',
    matchStatus: match ? toPublicStatus(match.status) : 'upcoming',
    running: heartbeatFresh,
    instanceId: heartbeat?.instanceId ?? null,
    heartbeatAt: heartbeat ? heartbeat.lastTickAt.toISOString() : null,
    intervalMs,
    pauseAllowed: isSimulatorPauseAllowed,
    desiredState: control?.desiredState ?? 'RUNNING',
    current: {
      cycleId: match?.currentCycle?.id ?? match?.currentCycleId ?? null,
      cycleNumber: match?.currentCycle?.cycleNumber ?? null,
      inningsNumber: match?.currentInningsNumber ?? null,
      lastSeq: match?.lastSeq ?? 0,
      lastBallAt: match?.lastBallAt ? match.lastBallAt.toISOString() : null,
    },
    serverTime: new Date().toISOString(),
  };
}

/**
 * Start/pause the demo simulator. Pausing is refused outside development so the
 * public demo can never be switched off in evaluation or production.
 */
export async function setSimulatorDesiredState(
  desiredState: 'RUNNING' | 'PAUSED',
  actor: AuditActor,
  reason?: string,
): Promise<AdminSimulatorStatusDto> {
  if (desiredState === 'PAUSED' && !isSimulatorPauseAllowed) {
    throw new DomainError(
      'PAUSE_DISABLED',
      'Simulator pause is disabled in this environment. The public demo always stays live.',
      409,
    );
  }
  await prisma.simulatorControl.upsert({
    where: { matchId: 'demo' },
    create: { matchId: 'demo', desiredState, reason: reason?.slice(0, 200) ?? null, updatedById: actor.userId },
    update: { desiredState, reason: reason?.slice(0, 200) ?? null, updatedById: actor.userId },
  });
  await writeAuditLog({
    actorId: actor.userId,
    action: desiredState === 'PAUSED' ? 'simulator.pause' : 'simulator.start',
    entityType: 'simulator',
    entityId: 'demo',
    metadata: { reason: reason ?? null },
    ip: actor.ip,
    requestId: actor.requestId,
  });
  return getSimulatorStatus();
}

/** Database, Redis and simulator connectivity snapshot for administrators. */
export async function getSystemHealth(): Promise<AdminSystemHealthDto> {
  let database: AdminSystemHealthDto['database'];
  const dbStart = Date.now();
  try {
    await prisma.$queryRaw`SELECT 1`;
    database = { ok: true, latencyMs: Date.now() - dbStart };
  } catch (error) {
    database = { ok: false, latencyMs: null, error: error instanceof Error ? error.message : 'Database check failed' };
  }

  const redisPing = await redisService.ping();
  const redis: AdminSystemHealthDto['redis'] = {
    ok: redisPing.ok,
    enabled: redisPing.enabled,
    latencyMs: redisPing.latencyMs,
    ...(redisPing.error ? { error: redisPing.error } : {}),
  };

  const [heartbeat, demo] = await Promise.all([
    prisma.simulatorHeartbeat.findUnique({ where: { matchId: 'demo' } }).catch(() => null),
    prisma.match
      .findUnique({ where: { publicId: 'demo' }, select: { lastSeq: true, lastBallAt: true } })
      .catch(() => null),
  ]);
  const intervalMs = env.SIMULATOR_INTERVAL_MS;
  const simulatorRunning = heartbeat
    ? Date.now() - heartbeat.lastTickAt.getTime() < Math.max(intervalMs * 3 + 1000, 9000)
    : false;

  return {
    status: database.ok && (!redis.enabled || redis.ok) ? 'ok' : 'degraded',
    uptimeSeconds: Math.round(process.uptime()),
    timestamp: new Date().toISOString(),
    version: env.APP_VERSION,
    node: process.version,
    database,
    redis,
    simulator: {
      running: simulatorRunning,
      heartbeatAt: heartbeat ? heartbeat.lastTickAt.toISOString() : null,
      lastBallAt: demo?.lastBallAt ? demo.lastBallAt.toISOString() : null,
      lastSeq: demo?.lastSeq ?? null,
    },
  };
}

function mapAuditLog(row: {
  id: string;
  actorId: string | null;
  action: string;
  entityType: string | null;
  entityId: string | null;
  metadata: Prisma.JsonValue;
  ip: string | null;
  requestId: string | null;
  createdAt: Date;
  actor: { name: string; email: string } | null;
}): AuditLogDto {
  return {
    id: row.id,
    actorId: row.actorId,
    actorName: row.actor?.name ?? null,
    actorEmail: row.actor?.email ?? null,
    action: row.action,
    entityType: row.entityType,
    entityId: row.entityId,
    metadata:
      row.metadata && typeof row.metadata === 'object' && !Array.isArray(row.metadata)
        ? (row.metadata as Record<string, unknown>)
        : null,
    ip: row.ip,
    requestId: row.requestId,
    createdAt: row.createdAt.toISOString(),
  };
}

export async function listAuditLogs(
  page: number,
  limit: number,
): Promise<{ logs: AuditLogDto[]; total: number; page: number; limit: number }> {
  const [rows, total] = await Promise.all([
    prisma.auditLog.findMany({
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      skip: (page - 1) * limit,
      take: limit,
      include: { actor: { select: { name: true, email: true } } },
    }),
    prisma.auditLog.count(),
  ]);
  return { logs: rows.map(mapAuditLog), total, page, limit };
}

/** Aggregated admin overview from real stored data. */
export async function getDashboard(): Promise<AdminDashboardDto> {
  const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
  const startOfDay = new Date();
  startOfDay.setUTCHours(0, 0, 0, 0);

  const [
    usersTotal,
    admins,
    fans,
    newUsers,
    teams,
    players,
    matchGroups,
    deliveriesTotal,
    deliveriesToday,
    cycles,
    simulator,
    system,
    recentLogs,
  ] = await Promise.all([
    prisma.user.count(),
    prisma.user.count({ where: { role: 'admin' } }),
    prisma.user.count({ where: { role: 'fan' } }),
    prisma.user.count({ where: { createdAt: { gte: sevenDaysAgo } } }),
    prisma.team.count(),
    prisma.player.count(),
    prisma.match.groupBy({ by: ['status'], _count: { _all: true } }),
    prisma.ball.count(),
    prisma.ball.count({ where: { timestamp: { gte: startOfDay } } }),
    prisma.matchCycle.count(),
    getSimulatorStatus(),
    getSystemHealth(),
    prisma.auditLog.findMany({
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: 8,
      include: { actor: { select: { name: true, email: true } } },
    }),
  ]);

  const byStatus = new Map(matchGroups.map((group) => [group.status, group._count._all]));
  const live = (byStatus.get('LIVE') ?? 0) + (byStatus.get('INNINGS_BREAK') ?? 0);
  const upcoming = byStatus.get('UPCOMING') ?? 0;
  const completed = byStatus.get('COMPLETED') ?? 0;

  return {
    users: { total: usersTotal, admins, fans, newLast7Days: newUsers },
    teams,
    players,
    matches: { total: live + upcoming + completed + (byStatus.get('ABANDONED') ?? 0), live, upcoming, completed },
    deliveries: { total: deliveriesTotal, today: deliveriesToday, cycles },
    simulator,
    system,
    recentAuditLogs: recentLogs.map(mapAuditLog),
  };
}

// ---------------------------------------------------------------------------
// Admin team and player management
// ---------------------------------------------------------------------------

export async function listAdminTeams(): Promise<{ teams: Array<TeamDto & { playerCount: number }> }> {
  const teams = await prisma.team.findMany({
    include: { _count: { select: { players: true } } },
    orderBy: { name: 'asc' },
  });
  return { teams: teams.map((team) => ({ ...toTeamDto(team), playerCount: team._count.players })) };
}

function slugify(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
}

async function uniqueTeamSlug(name: string): Promise<string> {
  const base = slugify(name) || 'team';
  let candidate = base;
  let suffix = 2;
  while (await prisma.team.findUnique({ where: { slug: candidate }, select: { id: true } })) {
    candidate = `${base}-${suffix}`;
    suffix += 1;
  }
  return candidate;
}

export interface TeamInput {
  name: string;
  shortName: string;
  primaryColor: string;
  secondaryColor: string;
  description: string;
  logoKey: string;
  homeVenue?: string;
}

export async function createTeam(input: TeamInput, actor: AuditActor): Promise<TeamDto> {
  const slug = await uniqueTeamSlug(input.name);
  const team = await prisma.team.create({
    data: {
      slug,
      name: input.name,
      shortName: input.shortName,
      primaryColor: input.primaryColor,
      secondaryColor: input.secondaryColor,
      description: input.description,
      logo: `/logos/${input.logoKey}.svg`,
      homeVenue: input.homeVenue ?? null,
      isSynthetic: true,
    },
  });
  await writeAuditLog({
    actorId: actor.userId,
    action: 'team.create',
    entityType: 'team',
    entityId: team.id,
    metadata: { name: team.name },
    ip: actor.ip,
    requestId: actor.requestId,
  });
  return toTeamDto(team);
}

export async function updateTeam(id: string, input: Partial<TeamInput>, actor: AuditActor): Promise<TeamDto> {
  const existing = await prisma.team.findUnique({ where: { id } });
  if (!existing) throw new DomainError('TEAM_NOT_FOUND', 'Team was not found', 404);
  const team = await prisma.team.update({
    where: { id },
    data: {
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.shortName !== undefined ? { shortName: input.shortName } : {}),
      ...(input.primaryColor !== undefined ? { primaryColor: input.primaryColor } : {}),
      ...(input.secondaryColor !== undefined ? { secondaryColor: input.secondaryColor } : {}),
      ...(input.description !== undefined ? { description: input.description } : {}),
      ...(input.homeVenue !== undefined ? { homeVenue: input.homeVenue } : {}),
      ...(input.logoKey !== undefined ? { logo: `/logos/${input.logoKey}.svg` } : {}),
    },
  });
  await writeAuditLog({
    actorId: actor.userId,
    action: 'team.update',
    entityType: 'team',
    entityId: team.id,
    metadata: { fields: Object.keys(input) },
    ip: actor.ip,
    requestId: actor.requestId,
  });
  return toTeamDto(team);
}

export async function deleteTeam(id: string, actor: AuditActor): Promise<void> {
  const team = await prisma.team.findUnique({
    where: { id },
    include: { _count: { select: { players: true, homeMatches: true, awayMatches: true } } },
  });
  if (!team) throw new DomainError('TEAM_NOT_FOUND', 'Team was not found', 404);
  if (team._count.players > 0 || team._count.homeMatches > 0 || team._count.awayMatches > 0) {
    throw new DomainError(
      'TEAM_IN_USE',
      'This team has players or matches and cannot be deleted. Remove its players first.',
      409,
    );
  }
  await prisma.team.delete({ where: { id } });
  await writeAuditLog({
    actorId: actor.userId,
    action: 'team.delete',
    entityType: 'team',
    entityId: id,
    metadata: { name: team.name },
    ip: actor.ip,
    requestId: actor.requestId,
  });
}

export async function listAdminPlayers(teamId?: string): Promise<{ players: PlayerDto[]; total: number }> {
  const players = await prisma.player.findMany({
    where: teamId ? { teamId } : undefined,
    include: { team: true },
    orderBy: [{ team: { name: 'asc' } }, { squadOrder: 'asc' }, { fullName: 'asc' }],
  });
  return { players: players.map((p) => toPlayerDto(p, p.team)), total: players.length };
}

export interface PlayerInput {
  teamId: string;
  fullName: string;
  role: 'BATTER' | 'BOWLER' | 'ALL_ROUNDER' | 'WICKETKEEPER';
  battingStyle: string;
  bowlingStyle?: string;
  jerseyNumber: number;
  imageUrl?: string;
}

export async function createPlayer(input: PlayerInput, actor: AuditActor): Promise<PlayerDto> {
  const team = await prisma.team.findUnique({ where: { id: input.teamId } });
  if (!team) throw new DomainError('TEAM_NOT_FOUND', 'The selected team does not exist', 404);
  const maxOrder = await prisma.player.aggregate({ where: { teamId: team.id }, _max: { squadOrder: true } });
  const player = await prisma.player.create({
    data: {
      teamId: team.id,
      fullName: input.fullName,
      role: input.role,
      battingStyle: input.battingStyle,
      bowlingStyle: input.bowlingStyle ?? null,
      jerseyNumber: input.jerseyNumber,
      imageUrl: input.imageUrl ?? null,
      squadOrder: (maxOrder._max.squadOrder ?? 0) + 1,
      isSynthetic: true,
    },
  });
  await writeAuditLog({
    actorId: actor.userId,
    action: 'player.create',
    entityType: 'player',
    entityId: player.id,
    metadata: { name: player.fullName, teamId: team.id },
    ip: actor.ip,
    requestId: actor.requestId,
  });
  return toPlayerDto(player, team);
}

export async function updatePlayer(id: string, input: Partial<PlayerInput>, actor: AuditActor): Promise<PlayerDto> {
  const existing = await prisma.player.findUnique({ where: { id } });
  if (!existing) throw new DomainError('PLAYER_NOT_FOUND', 'Player was not found', 404);
  if (input.teamId && input.teamId !== existing.teamId) {
    const team = await prisma.team.findUnique({ where: { id: input.teamId }, select: { id: true } });
    if (!team) throw new DomainError('TEAM_NOT_FOUND', 'The selected team does not exist', 404);
  }
  const player = await prisma.player.update({
    where: { id },
    data: {
      ...(input.teamId !== undefined ? { teamId: input.teamId } : {}),
      ...(input.fullName !== undefined ? { fullName: input.fullName } : {}),
      ...(input.role !== undefined ? { role: input.role } : {}),
      ...(input.battingStyle !== undefined ? { battingStyle: input.battingStyle } : {}),
      ...(input.bowlingStyle !== undefined ? { bowlingStyle: input.bowlingStyle || null } : {}),
      ...(input.jerseyNumber !== undefined ? { jerseyNumber: input.jerseyNumber } : {}),
      ...(input.imageUrl !== undefined ? { imageUrl: input.imageUrl || null } : {}),
    },
    include: { team: true },
  });
  await writeAuditLog({
    actorId: actor.userId,
    action: 'player.update',
    entityType: 'player',
    entityId: player.id,
    metadata: { fields: Object.keys(input) },
    ip: actor.ip,
    requestId: actor.requestId,
  });
  return toPlayerDto(player, player.team);
}

export async function deletePlayer(id: string, actor: AuditActor): Promise<void> {
  const player = await prisma.player.findUnique({ where: { id } });
  if (!player) throw new DomainError('PLAYER_NOT_FOUND', 'Player was not found', 404);
  const [selections, balls, batting, bowling, partnerships] = await Promise.all([
    prisma.matchPlayer.count({ where: { playerId: id } }),
    prisma.ball.count({
      where: { OR: [{ batterId: id }, { nonStrikerId: id }, { bowlerId: id }, { dismissedPlayerId: id }] },
    }),
    prisma.battingStatistics.count({ where: { playerId: id } }),
    prisma.bowlingStatistics.count({ where: { playerId: id } }),
    prisma.partnership.count({ where: { OR: [{ batter1Id: id }, { batter2Id: id }] } }),
  ]);
  if (selections + balls + batting + bowling + partnerships > 0) {
    throw new DomainError('PLAYER_IN_USE', 'This player has match records and cannot be deleted', 409);
  }
  await prisma.player.delete({ where: { id } });
  await writeAuditLog({
    actorId: actor.userId,
    action: 'player.delete',
    entityType: 'player',
    entityId: id,
    metadata: { name: player.fullName },
    ip: actor.ip,
    requestId: actor.requestId,
  });
}

export async function getAnalytics() {
  const [predictions, settled, chatMessages, aiCommentary, users, matches, cycles] = await Promise.all([
    prisma.prediction.count(),
    prisma.prediction.findMany({ where: { status: 'SETTLED' }, select: { points: true, userId: true } }),
    prisma.chatMessage.count(),
    prisma.aICommentary.count(),
    prisma.user.count(),
    prisma.match.count(),
    prisma.matchCycle.count(),
  ]);
  const totalPoints = settled.reduce((s, p) => s + p.points, 0);
  const correct = settled.filter((p) => p.points === 10).length;
  const activePredictors = new Set(settled.map((p) => p.userId)).size;
  return {
    users,
    matches,
    cycles,
    predictions: { total: predictions, settled: settled.length, correct, accuracy: settled.length ? Math.round((correct / settled.length) * 100) : 0, activePredictors, totalPoints },
    chatMessages,
    aiCommentary,
  };
}

export async function listChatReports() {
  const reports = await prisma.chatReport.findMany({ orderBy: { createdAt: 'desc' }, take: 100 });
  const messageIds = [...new Set(reports.map((r) => r.messageId))];
  const messages = messageIds.length ? await prisma.chatMessage.findMany({ where: { id: { in: messageIds } } }) : [];
  const map = new Map(messages.map((m) => [m.id, m]));
  return { reports: reports.map((r) => ({ ...r, message: map.get(r.messageId) ?? null })) };
}

export async function getAiMetrics() {
  const cfg = getAIConfig();
  const [metrics, heartbeat, allMetrics] = await Promise.all([
    redisService.hgetall('krikbuzz:ai:metrics'),
    redisService.getJson<string>('krikbuzz:ai:worker:heartbeat'),
    redisService.hgetall('krikbuzz:ai:metrics'),
  ]);
  const cq = getCommentaryQueue();
  const sq = getSummaryQueue();
  const safeCounts = async (q: any) => {
    if (!q) return null;
    try {
      const counts = await q.getJobCounts('waiting', 'active', 'completed', 'failed', 'delayed');
      return counts;
    } catch {
      return null;
    }
  };
  const [commentaryQueue, summaryQueue, commentaryRows, fallbackRows, summaryRows] = await Promise.all([
    safeCounts(cq),
    safeCounts(sq),
    prisma.aICommentary.count({ where: { source: 'ai' } }),
    prisma.aICommentary.count({ where: { source: 'fallback' } }),
    prisma.aIInningsSummary.count(),
  ]);
  const status = await getAIStatus();
  return {
    provider: { provider: cfg.provider, model: cfg.model, configured: Boolean(cfg.apiKey) },
    availability: status,
    worker: { heartbeatAt: heartbeat ?? null, online: Boolean(heartbeat && Date.now() - new Date(heartbeat).getTime() < 45_000) },
    queues: { commentary: commentaryQueue, summary: summaryQueue },
    metrics: { ...allMetrics, ...metrics },
    commentary: { llm: commentaryRows, fallback: fallbackRows, total: commentaryRows + fallbackRows },
    summaries: summaryRows,
    push: { sent: Number(metrics.push_sent ?? 0), failed: Number(metrics.push_failed ?? 0), removed: Number(metrics.push_removed ?? 0) },
  };
}

export type { Team };
