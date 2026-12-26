import type { Request, RequestHandler } from 'express';
import jwt from 'jsonwebtoken';
import { prisma } from '@krikbuzz/database';
import { env } from '../config/env';
import { asyncHandler } from '../utils/async-handler';
import { forbidden, unauthorized } from '../utils/errors';

export interface AccessTokenPayload extends jwt.JwtPayload {
  sub: string;
  role: 'fan' | 'admin';
  typ: 'access';
}

export function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header) return null;
  const [scheme, ...rest] = header.split(' ');
  if (!scheme || scheme.toLowerCase() !== 'bearer') return null;
  const token = rest.join(' ').trim();
  return token.length > 0 ? token : null;
}

export function verifyAccessToken(token: string): AccessTokenPayload {
  try {
    const decoded = jwt.verify(token, env.JWT_SECRET, {
      algorithms: ['HS256'],
      issuer: 'krikbuzz-api',
      audience: 'krikbuzz-web',
    });
    if (typeof decoded === 'string' || decoded.typ !== 'access' || typeof decoded.sub !== 'string') {
      throw unauthorized('INVALID_TOKEN', 'Invalid access token');
    }
    return decoded as AccessTokenPayload;
  } catch (error) {
    if (error instanceof jwt.TokenExpiredError) {
      throw unauthorized('TOKEN_EXPIRED', 'Access token has expired');
    }
    if (error instanceof jwt.JsonWebTokenError || error instanceof jwt.NotBeforeError) {
      throw unauthorized('INVALID_TOKEN', 'Invalid access token');
    }
    throw error;
  }
}

/**
 * Require a valid Bearer access token. The user and role are loaded from the
 * database on every request so revoked accounts and role changes apply at once.
 */
export const authenticate: RequestHandler = asyncHandler(async (req, _res, next) => {
  const token = extractBearerToken(req);
  if (!token) throw unauthorized('UNAUTHORIZED', 'Authentication required');
  const payload = verifyAccessToken(token);
  const user = await prisma.user.findUnique({
    where: { id: payload.sub },
    select: { id: true, email: true, name: true, role: true },
  });
  if (!user) throw unauthorized('INVALID_TOKEN', 'User no longer exists');
  req.user = user;
  next();
});

/** Attach the user when a valid token is present; never fails. */
export const optionalAuthenticate: RequestHandler = asyncHandler(async (req, _res, next) => {
  const token = extractBearerToken(req);
  if (!token) return next();
  try {
    const payload = verifyAccessToken(token);
    const user = await prisma.user.findUnique({
      where: { id: payload.sub },
      select: { id: true, email: true, name: true, role: true },
    });
    if (user) req.user = user;
  } catch {
    // Ignore invalid tokens on public routes.
  }
  next();
});

/** Server-side role enforcement. Use after `authenticate`. */
export function requireRole(...roles: Array<'fan' | 'admin'>): RequestHandler {
  return (req, _res, next) => {
    if (!req.user) {
      next(unauthorized('UNAUTHORIZED', 'Authentication required'));
      return;
    }
    if (!roles.includes(req.user.role as 'fan' | 'admin')) {
      next(forbidden('FORBIDDEN', 'You do not have permission to perform this action'));
      return;
    }
    next();
  };
}
