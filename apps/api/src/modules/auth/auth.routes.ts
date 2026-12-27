import { Router } from 'express';
import { changePasswordSchema, loginSchema, logoutSchema, refreshSchema, signupSchema } from '@krikbuzz/contracts';
import { asyncHandler } from '../../utils/async-handler';
import { authenticate } from '../../middleware/auth';
import { authRateLimiter, refreshRateLimiter } from '../../middleware/rate-limit';
import { validate } from '../../middleware/validate';
import {
  changePasswordController,
  loginController,
  logoutController,
  meController,
  refreshController,
  signupController,
} from './auth.controller';

export const authRouter = Router();

authRouter.post('/signup', authRateLimiter, validate({ body: signupSchema }), asyncHandler(signupController));
authRouter.post('/login', authRateLimiter, validate({ body: loginSchema }), asyncHandler(loginController));
authRouter.post('/refresh', refreshRateLimiter, validate({ body: refreshSchema }), asyncHandler(refreshController));
authRouter.post('/logout', validate({ body: logoutSchema }), asyncHandler(logoutController));
authRouter.post(
  '/change-password',
  authenticate,
  authRateLimiter,
  validate({ body: changePasswordSchema }),
  asyncHandler(changePasswordController),
);
authRouter.get('/me', authenticate, asyncHandler(meController));
