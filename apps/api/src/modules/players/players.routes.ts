import { Router } from 'express';
import { idParamSchema } from '@krikbuzz/contracts';
import { asyncHandler } from '../../utils/async-handler';
import { paramsOf, validate } from '../../middleware/validate';
import * as playersService from './players.service';

export const playersRouter = Router();

playersRouter.get(
  '/:id',
  validate({ params: idParamSchema }),
  asyncHandler(async (req, res) => {
    const { id } = paramsOf<{ id: string }>(req);
    const player = await playersService.getPlayerDetail(id);
    res.status(200).json({ player });
  }),
);
