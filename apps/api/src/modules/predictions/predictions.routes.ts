import { Router } from 'express';
import { z } from 'zod';
import { authenticate } from '../../middleware/auth';
import { asyncHandler } from '../../utils/async-handler';
import * as ctrl from './predictions.controller';

const bucketEnum = z.enum(['0-5', '6-10', '11+']);

const submitSchema = z.object({
  innings: z.number().int().min(1).max(2),
  over: z.number().int().min(1).max(50),
  bucket: bucketEnum,
  cycleId: z.string().optional(),
});

export const predictionsRouter = Router();

predictionsRouter.post(
  '/:id/predictions',
  authenticate,
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    const body = submitSchema.parse(req.body);
    const userId = (req as any).user.id;
    const result = await ctrl.submit(id, userId, body.innings, body.over, body.bucket, body.cycleId);
    res.status(201).json(result);
  }),
);

predictionsRouter.get(
  '/:id/leaderboard',
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    const cycleId = (req.query.cycleId as string) || undefined;
    const result = await ctrl.leaderboard(id, cycleId);
    res.status(200).json(result);
  }),
);

predictionsRouter.get(
  '/:id/predictions/me',
  authenticate,
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    const userId = (req as any).user.id;
    const result = await ctrl.me(id, userId);
    res.status(200).json(result);
  }),
);
