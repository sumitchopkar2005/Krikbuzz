import { Router } from 'express';
import { idParamSchema } from '@krikbuzz/contracts';
import { asyncHandler } from '../../utils/async-handler';
import { unprocessable } from '../../utils/errors';
import { paramsOf, validate } from '../../middleware/validate';
import * as teamsService from './teams.service';

export const teamsRouter = Router();

teamsRouter.get(
  '/',
  asyncHandler(async (_req, res) => {
    const result = await teamsService.listTeams();
    res.status(200).json(result);
  }),
);

teamsRouter.get(
  '/:id',
  validate({ params: idParamSchema }),
  asyncHandler(async (req, res) => {
    try {
      const team = await teamsService.getTeamDetail(paramsOf<{ id: string }>(req).id);
      res.status(200).json({ team });
    } catch (error) {
      throw error;
    }
  }),
);

teamsRouter.get(
  '/:id/players',
  validate({ params: idParamSchema }),
  asyncHandler(async (req, res) => {
    const { id } = paramsOf<{ id: string }>(req);
    if (!id) throw unprocessable('VALIDATION_ERROR', 'Team id is required');
    const result = await teamsService.getTeamPlayers(id);
    res.status(200).json(result);
  }),
);
