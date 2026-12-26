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
import { getWsMetrics } from '../../realtime/ws-server';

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
    res.status(200).json(getWsMetrics());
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
