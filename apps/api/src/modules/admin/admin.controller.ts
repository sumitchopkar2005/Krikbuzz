import { randomUUID } from 'node:crypto';
import { prisma, DomainError } from '@krikbuzz/database';
import { getCommentaryQueue, getSummaryQueue } from '../../services/ai-queue';
import { Router, type Request } from 'express';
import { z } from 'zod';
import {
  auditLogQuerySchema,
  createPlayerSchema,
  createTeamSchema,
  idParamSchema,
  updatePlayerSchema,
  updateTeamSchema,
} from '@krikbuzz/contracts';
import { asyncHandler } from '../../utils/async-handler';
import { authenticate, requireRole } from '../../middleware/auth';
import { bodyOf, paramsOf, queryOf, validate } from '../../middleware/validate';
import * as adminService from './admin.service';
import { clusterMetrics } from '../../realtime/ws-server';

const pauseBodySchema = z
  .object({ reason: z.string().trim().max(200).optional() })
  .strict()
  .optional()
  .default({});

const playersQuerySchema = z.object({ teamId: z.string().trim().min(1).max(120).optional() });

function actor(req: Request): adminService.AuditActor {
  return { userId: req.user!.id, ip: req.ip ?? null, requestId: req.requestId };
}

export const adminRouter = Router();

adminRouter.use(authenticate, requireRole('admin'));

adminRouter.get(
  '/dashboard',
  asyncHandler(async (_req, res) => {
    res.status(200).json(await adminService.getDashboard());
  }),
);

adminRouter.get(
  '/simulator/status',
  asyncHandler(async (_req, res) => {
    res.status(200).json(await adminService.getSimulatorStatus());
  }),
);

adminRouter.post(
  '/simulator/start',
  asyncHandler(async (req, res) => {
    const status = await adminService.setSimulatorDesiredState('RUNNING', actor(req));
    res.status(200).json(status);
  }),
);

adminRouter.post(
  '/simulator/pause',
  validate({ body: pauseBodySchema }),
  asyncHandler(async (req, res) => {
    const { reason } = bodyOf<{ reason?: string }>(req);
    const status = await adminService.setSimulatorDesiredState('PAUSED', actor(req), reason);
    res.status(200).json(status);
  }),
);

adminRouter.get(
  '/system/health',
  asyncHandler(async (_req, res) => {
    res.status(200).json(await adminService.getSystemHealth());
  }),
);

adminRouter.get(
  '/ws/metrics',
  asyncHandler(async (_req, res) => {
    res.status(200).json(await clusterMetrics());
  }),
);

adminRouter.get(
  '/analytics',
  asyncHandler(async (_req, res) => {
    res.status(200).json(await adminService.getAnalytics());
  }),
);

adminRouter.get(
  '/chat/reports',
  asyncHandler(async (_req, res) => {
    res.status(200).json(await adminService.listChatReports());
  }),
);

adminRouter.get(
  '/ai/metrics',
  asyncHandler(async (_req, res) => {
    res.status(200).json(await adminService.getAiMetrics());
  }),
);

adminRouter.get(
  '/audit-logs',
  validate({ query: auditLogQuerySchema }),
  asyncHandler(async (req, res) => {
    const { page, limit } = queryOf<{ page: number; limit: number }>(req);
    res.status(200).json(await adminService.listAuditLogs(page, limit));
  }),
);

adminRouter.get(
  '/teams',
  asyncHandler(async (_req, res) => {
    res.status(200).json(await adminService.listAdminTeams());
  }),
);

adminRouter.post(
  '/teams',
  validate({ body: createTeamSchema }),
  asyncHandler(async (req, res) => {
    const team = await adminService.createTeam(bodyOf<adminService.TeamInput>(req), actor(req));
    res.status(201).json({ team });
  }),
);

adminRouter.patch(
  '/teams/:id',
  validate({ params: idParamSchema, body: updateTeamSchema }),
  asyncHandler(async (req, res) => {
    const team = await adminService.updateTeam(
      paramsOf<{ id: string }>(req).id,
      bodyOf<Partial<adminService.TeamInput>>(req),
      actor(req),
    );
    res.status(200).json({ team });
  }),
);

adminRouter.delete(
  '/teams/:id',
  validate({ params: idParamSchema }),
  asyncHandler(async (req, res) => {
    await adminService.deleteTeam(paramsOf<{ id: string }>(req).id, actor(req));
    res.status(200).json({ success: true });
  }),
);

adminRouter.get(
  '/players',
  validate({ query: playersQuerySchema }),
  asyncHandler(async (req, res) => {
    const { teamId } = queryOf<{ teamId?: string }>(req);
    res.status(200).json(await adminService.listAdminPlayers(teamId));
  }),
);

adminRouter.post(
  '/players',
  validate({ body: createPlayerSchema }),
  asyncHandler(async (req, res) => {
    const player = await adminService.createPlayer(bodyOf<adminService.PlayerInput>(req), actor(req));
    res.status(201).json({ player });
  }),
);

adminRouter.patch(
  '/players/:id',
  validate({ params: idParamSchema, body: updatePlayerSchema }),
  asyncHandler(async (req, res) => {
    const player = await adminService.updatePlayer(
      paramsOf<{ id: string }>(req).id,
      bodyOf<Partial<adminService.PlayerInput>>(req),
      actor(req),
    );
    res.status(200).json({ player });
  }),
);

adminRouter.delete(
  '/players/:id',
  validate({ params: idParamSchema }),
  asyncHandler(async (req, res) => {
    await adminService.deletePlayer(paramsOf<{ id: string }>(req).id, actor(req));
    res.status(200).json({ success: true });
  }),
);

adminRouter.get('/operations', asyncHandler(async (req, res) => {
  const q = z.string().trim().max(100).parse(req.query.q ?? '');
  const [users, pending, oldest, subscriptions, predictions] = await Promise.all([
    prisma.user.findMany({ where: { OR: [{ name: { contains: q, mode: 'insensitive' } }, { email: { contains: q, mode: 'insensitive' } }] },
      select: {id:true,name:true,role:true,email:true}, orderBy:{createdAt:'desc'}, take:20 }),
    prisma.outboxEvent.count({where:{publishedAt:null}}),
    prisma.outboxEvent.findFirst({where:{publishedAt:null}, orderBy:{createdAt:'asc'}, select:{createdAt:true,attempts:true}}),
    prisma.pushSubscription.count(),
    prisma.prediction.groupBy({by:['status'],_count:true}),
  ]);
  const failed = await Promise.all([getCommentaryQueue(),getSummaryQueue()].map(async queue => {
    if (!queue) return null;
    try {
      return (await queue.getFailed(0,19)).map(job => ({id:job.id,queue:queue.name,attempts:job.attemptsMade,finished:job.finishedOn}));
    } catch { return null; }
  }));
  res.json({users,pending,oldest,subscriptions,predictions,failed:failed.flat().filter(Boolean),queuesAvailable:failed.every(Boolean)});
}));

adminRouter.post('/jobs/:queue/:job/retry', asyncHandler(async (req,res) => {
  const name = z.enum(['ai-commentary','ai-summary']).parse(req.params.queue);
  const id = z.string().regex(/^[\w-]{1,200}$/).parse(req.params.job);
  const queue = name === 'ai-commentary' ? getCommentaryQueue() : getSummaryQueue();
  const job = await queue?.getJob(id);
  if (!job || !(await job.isFailed())) throw new DomainError('NOT_FAILED','Job is not failed',409);
  await prisma.auditLog.create({data:{actorId:req.user!.id,action:'job.retry.request',entityType:name,entityId:id}});
  await job.retry('failed');
  res.json({ok:true});
}));

const fixture = z.object({
  title:z.string().trim().min(3).max(120), venue:z.string().trim().min(2).max(120),
  scheduledStart:z.coerce.date(), homeTeamId:z.string().min(1), awayTeamId:z.string().min(1)
}).strict().refine(data=>data.homeTeamId!==data.awayTeamId,'Choose different teams');

adminRouter.post('/matches', asyncHandler(async (req,res) => {
  const data = fixture.parse(req.body);
  const match = await prisma.$transaction(async tx => {
    const created = await tx.match.create({data:{...data,publicId:'fixture-'+randomUUID()}});
    await tx.auditLog.create({data:{actorId:req.user!.id,action:'match.create',entityType:'match',entityId:created.id}});
    return created;
  });
  res.status(201).json({id:match.publicId});
}));

adminRouter.patch('/matches/:id', asyncHandler(async (req,res) => {
  const id = z.string().min(1).max(100).parse(req.params.id);
  if (id === 'demo') throw new DomainError('PROTECTED','The permanent demo is protected',409);
  const data = z.union([fixture,z.object({status:z.literal('ABANDONED')}).strict()]).parse(req.body);
  await prisma.$transaction(async tx => {
    const lock = 'krikbuzz:match:' + id;
    await tx.$queryRaw`SELECT 1 FROM (SELECT pg_advisory_xact_lock(hashtextextended(${lock},0))) AS lock`;
    const updated = await tx.match.updateMany({where:{publicId:id,status:'UPCOMING',lastSeq:0},data});
    if (!updated.count) throw new DomainError('LOCKED','Only unstarted fixtures can change',409);
    await tx.auditLog.create({data:{actorId:req.user!.id,action:'match.change',entityType:'match',entityId:id,metadata:{fields:Object.keys(data)}}});
  });
  res.json({ok:true});
}));
