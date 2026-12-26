import { Router } from 'express';
import { updatePreferencesSchema, updateProfileSchema } from '@krikbuzz/contracts';
import { asyncHandler } from '../../utils/async-handler';
import { authenticate } from '../../middleware/auth';
import { bodyOf, validate } from '../../middleware/validate';
import * as authService from '../auth/auth.service';

export const usersRouter = Router();

usersRouter.use(authenticate);

usersRouter.patch(
  '/me',
  validate({ body: updateProfileSchema }),
  asyncHandler(async (req, res) => {
    const input = bodyOf<{ name?: string; email?: string }>(req);
    const user = await authService.updateProfile(req.user!.id, input);
    res.status(200).json({ user });
  }),
);

usersRouter.patch(
  '/me/preferences',
  validate({ body: updatePreferencesSchema }),
  asyncHandler(async (req, res) => {
    const input = bodyOf<Parameters<typeof authService.updatePreferences>[1]>(req);
    const preferences = await authService.updatePreferences(req.user!.id, input);
    res.status(200).json({ preferences });
  }),
);
