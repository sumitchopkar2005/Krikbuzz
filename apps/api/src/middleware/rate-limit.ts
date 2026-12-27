import type { RequestHandler } from 'express';
import rateLimit from 'express-rate-limit';
import { env } from '../config/env';
import { redisService } from '../services/redis';

function distributed(scope: string, windowMs: number, limit: number): RequestHandler {
  const local = rateLimit({windowMs,limit,standardHeaders:'draft-7',legacyHeaders:false});
  return async (req,res,next) => {
    if (env.NODE_ENV === 'test') return next();
    if (!redisService.enabled) return local(req,res,next);
    const key = 'krikbuzz:limit:' + scope + ':' + (req.ip ?? 'unknown');
    const result = await redisService.slidingWindowLimit(key,windowMs,limit);
    if (!result) {
      res.status(503).json({error:{code:'LIMITER_UNAVAILABLE',message:'Please retry shortly.'}});
      return;
    }
    if (!result.allowed) {
      res.status(429).json({error:{code:'RATE_LIMITED',message:'Too many requests. Please wait and try again.'}});
      return;
    }
    next();
  };
}
export const authRateLimiter = distributed('auth',env.AUTH_RATE_LIMIT_WINDOW_MINUTES*60000,env.AUTH_RATE_LIMIT_MAX);
// Guest page loads cannot authenticate. Keep them bounded without consuming
// the budget for requests that may actually rotate a refresh token.
const guestRefresh = distributed('refresh-guest', 60_000, 60);
const tokenRefresh = distributed('refresh', 60_000, 60);
export const refreshRateLimiter: RequestHandler = (req, res, next) => {
  const limiter = req.cookies?.kb_refresh || req.body?.refreshToken ? tokenRefresh : guestRefresh;
  return limiter(req, res, next);
};
export const simulateRateLimiter = distributed('simulate',10000,30);
