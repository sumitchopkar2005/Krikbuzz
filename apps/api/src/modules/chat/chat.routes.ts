import { Router } from 'express';
import { z } from 'zod';
import { authenticate, requireRole } from '../../middleware/auth';
import { asyncHandler } from '../../utils/async-handler';
import * as svc from './chat.service';

const sendSchema = z.object({ text: z.string().min(1).max(500) });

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
    const limit = Number(req.query.limit || 50);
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
    const result = await svc.reportMessage(messageId, userId, req.body?.reason);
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
