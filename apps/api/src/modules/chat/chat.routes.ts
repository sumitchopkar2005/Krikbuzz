import { Router } from 'express';
import { z } from 'zod';
import { authenticate, requireRole } from '../../middleware/auth';
import { asyncHandler } from '../../utils/async-handler';
import * as svc from './chat.service';

const sendSchema = z.object({ text: z.string().min(1).max(500) });
const restrictionSchema = z.object({ minutes: z.number().int().min(1).max(43_200).default(60), reason: z.string().max(200).optional() });

export const chatRouter = Router();

chatRouter.post(
  '/:id/chat',
  authenticate,
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    const body = sendSchema.parse(req.body);
    const userId = (req as any).user.id;
    const result = await svc.sendMessage(id, userId, body.text);
    res.status(201).json(result);
  }),
);

chatRouter.get(
  '/:id/chat',
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    const limit = z.coerce.number().int().min(1).max(100).parse(req.query.limit ?? 50);
    const result = await svc.getChatHistory(id, undefined, limit);
    res.status(200).json({ messages: result });
  }),
);

chatRouter.post(
  '/:id/chat/:messageId/report',
  authenticate,
  asyncHandler(async (req, res) => {
    const { messageId } = req.params;
    const userId = (req as any).user.id;
    const result = await svc.reportMessage(messageId, userId, z.string().trim().max(200).optional().parse(req.body?.reason));
    res.status(200).json(result);
  }),
);

chatRouter.delete(
  '/:id/chat/:messageId',
  authenticate,
  requireRole('admin'),
  asyncHandler(async (req, res) => {
    const { messageId } = req.params;
    const userId = (req as any).user.id;
    const result = await svc.removeMessage(messageId, userId);
    res.status(200).json(result);
  }),
);

chatRouter.post(
  '/:id/chat/users/:userId/mute',
  authenticate,
  requireRole('admin'),
  asyncHandler(async (req, res) => {
    const body = restrictionSchema.parse(req.body);
    const result = await svc.muteUser((req as any).user.id, req.params.id, req.params.userId, body.minutes, body.reason);
    res.status(201).json(result);
  }),
);

chatRouter.post(
  '/:id/chat/users/:userId/suspend',
  authenticate,
  requireRole('admin'),
  asyncHandler(async (req, res) => {
    const body = restrictionSchema.parse(req.body);
    const result = await svc.suspendUser((req as any).user.id, req.params.userId, body.minutes, body.reason);
    res.status(201).json(result);
  }),
);

chatRouter.post(
  '/:id/chat/users/:userId/unmute',
  authenticate,
  requireRole('admin'),
  asyncHandler(async (req, res) => {
    res.status(200).json(await svc.liftRestriction((req as any).user.id, req.params.userId, 'unmute', req.params.id));
  }),
);

chatRouter.post(
  '/:id/chat/users/:userId/unsuspend',
  authenticate,
  requireRole('admin'),
  asyncHandler(async (req, res) => {
    res.status(200).json(await svc.liftRestriction((req as any).user.id, req.params.userId, 'unsuspend'));
  }),
);
