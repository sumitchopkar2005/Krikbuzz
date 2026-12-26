import { Router } from 'express';
import {
  ballsQuerySchema,
  commentaryQuerySchema,
  cycleQuerySchema,
  idParamSchema,
  matchListQuerySchema,
  simulateBodySchema,
} from '@krikbuzz/contracts';
import { asyncHandler } from '../../utils/async-handler';
import { authenticate, requireRole } from '../../middleware/auth';
import { simulateRateLimiter } from '../../middleware/rate-limit';
import { validate } from '../../middleware/validate';
import * as controller from './matches.controller';

export const matchesRouter = Router();

matchesRouter.get('/', validate({ query: matchListQuerySchema }), asyncHandler(controller.listMatchesController));
matchesRouter.get('/:id', validate({ params: idParamSchema }), asyncHandler(controller.getMatchController));
matchesRouter.get(
  '/:id/balls',
  validate({ params: idParamSchema, query: ballsQuerySchema }),
  asyncHandler(controller.getBallsController),
);
matchesRouter.get(
  '/:id/scorecard',
  validate({ params: idParamSchema, query: cycleQuerySchema }),
  asyncHandler(controller.getScorecardController),
);
matchesRouter.get(
  '/:id/stats',
  validate({ params: idParamSchema, query: cycleQuerySchema }),
  asyncHandler(controller.getStatsController),
);
matchesRouter.get(
  '/:id/commentary',
  validate({ params: idParamSchema, query: commentaryQuerySchema }),
  asyncHandler(controller.getCommentaryController),
);
matchesRouter.get('/:id/cycles', validate({ params: idParamSchema }), asyncHandler(controller.getCyclesController));
matchesRouter.get(
  '/:id/partnerships',
  validate({ params: idParamSchema, query: cycleQuerySchema }),
  asyncHandler(controller.getPartnershipsController),
);
matchesRouter.post(
  '/:id/simulate',
  authenticate,
  requireRole('admin'),
  simulateRateLimiter,
  validate({ params: idParamSchema, body: simulateBodySchema }),
  asyncHandler(controller.simulateController),
);
