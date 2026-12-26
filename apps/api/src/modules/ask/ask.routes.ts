import { Router } from 'express';
import { z } from 'zod';
import { authenticate } from '../../middleware/auth';
import { asyncHandler } from '../../utils/async-handler';
import * as svc from './ask.service';

const schema = z.object({ question: z.string().min(1).max(500) });

export const askRouter = Router();

askRouter.post(
  '/:id/ask',
  authenticate,
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    const body = schema.parse(req.body);
    const result = await svc.ask(id, body.question);
    res.status(200).json(result);
  }),
);
