import { Router } from 'express';
import { asyncHandler } from '../../utils/async-handler';
import * as svc from './analytics.service';

export const analyticsRouter = Router();

analyticsRouter.get(
  '/:id/win-probability',
  asyncHandler(async (req, res) => {
    res.status(200).json(await svc.getWinProbability(req.params.id, req.query.cycleId as string | undefined));
  }),
);

analyticsRouter.get(
  '/:id/summary',
  asyncHandler(async (req, res) => {
    res.status(200).json(await svc.getInningsSummary(req.params.id, req.query.cycleId as string | undefined));
  }),
);
