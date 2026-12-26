import { Router } from 'express';
import { z } from 'zod';
import { authenticate } from '../../middleware/auth';
import { asyncHandler } from '../../utils/async-handler';
import * as svc from './push.service';

const subSchema = z.object({ endpoint: z.string().url(), p256dh: z.string(), auth: z.string() });

export const pushRouter = Router();
pushRouter.get('/push/vapid-public-key', asyncHandler(async (_req, res) => {
  res.json({ publicKey: svc.getVapidPublicKey() });
}));
pushRouter.post('/push/subscribe', authenticate, asyncHandler(async (req, res) => {
  const body = subSchema.parse(req.body);
  const userId = (req as any).user.id;
  const r = await svc.subscribe(userId, body.endpoint, body.p256dh, body.auth);
  res.status(201).json(r);
}));
pushRouter.post('/push/unsubscribe', authenticate, asyncHandler(async (req, res) => {
  const body = z.object({ endpoint: z.string() }).parse(req.body);
  res.json(await svc.unsubscribe(body.endpoint));
}));
pushRouter.get('/notifications/preferences', authenticate, asyncHandler(async (req, res) => {
  res.json(await svc.getPreferences((req as any).user.id));
}));
pushRouter.patch('/notifications/preferences', authenticate, asyncHandler(async (req, res) => {
  res.json(await svc.updatePreferences((req as any).user.id, req.body));
}));
