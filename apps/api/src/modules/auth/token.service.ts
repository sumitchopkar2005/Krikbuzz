import { createHash, randomBytes, randomUUID } from 'node:crypto';
import jwt from 'jsonwebtoken';
import type { User } from '@prisma/client';
import { prisma } from '@krikbuzz/database';
import { env } from '../../config/env';
import { unauthorized } from '../../utils/errors';

export const REFRESH_COOKIE_NAME = 'kb_refresh';

export interface TokenContext {
  ip?: string | null;
  userAgent?: string | null;
}

export interface IssuedTokens {
  token: string;
  refreshToken: string;
  expiresIn: number;
}

export function hashRefreshToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

function generateRefreshToken(): string {
  return randomBytes(48).toString('base64url');
}

function refreshExpiry(): Date {
  return new Date(Date.now() + env.REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000);
}

export function signAccessToken(user: Pick<User, 'id' | 'email' | 'role'>): string {
  return jwt.sign({ sub: user.id, email: user.email, role: user.role, typ: 'access' }, env.JWT_SECRET, {
    algorithm: 'HS256',
    expiresIn: env.JWT_ACCESS_TTL_SECONDS,
    issuer: 'krikbuzz-api',
    audience: 'krikbuzz-web',
  });
}

/** Create a refresh session and a short-lived access token for a user. */
export async function issueTokens(
  user: Pick<User, 'id' | 'email' | 'role'>,
  context: TokenContext & { familyId?: string },
): Promise<IssuedTokens> {
  const refreshToken = generateRefreshToken();
  await prisma.refreshSession.create({
    data: {
      userId: user.id,
      tokenHash: hashRefreshToken(refreshToken),
      familyId: context.familyId ?? randomUUID(),
      expiresAt: refreshExpiry(),
      ip: context.ip ?? null,
      userAgent: context.userAgent?.slice(0, 300) ?? null,
    },
  });
  return {
    token: signAccessToken(user),
    refreshToken,
    expiresIn: env.JWT_ACCESS_TTL_SECONDS,
  };
}

/**
 * Rotate a refresh token.
 * - The presented session is revoked and replaced by a new one in the same family.
 * - Presenting an already rotated token is treated as token reuse: the whole
 *   family is revoked and the request is rejected.
 */
export async function rotateRefreshToken(
  rawToken: string,
  context: TokenContext,
): Promise<{ tokens: IssuedTokens; user: User }> {
  const tokenHash = hashRefreshToken(rawToken);
  const session = await prisma.refreshSession.findUnique({
    where: { tokenHash },
    include: { user: true },
  });
  if (!session) throw unauthorized('INVALID_REFRESH_TOKEN', 'Refresh token is invalid');

  if (session.revokedAt) {
    await prisma.refreshSession.updateMany({
      where: { familyId: session.familyId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    throw unauthorized('REFRESH_TOKEN_REUSED', 'Refresh token has already been used. Please sign in again.');
  }
  if (session.expiresAt.getTime() <= Date.now()) {
    await prisma.refreshSession
      .update({ where: { id: session.id }, data: { revokedAt: new Date() } })
      .catch(() => undefined);
    throw unauthorized('REFRESH_TOKEN_EXPIRED', 'Session has expired. Please sign in again.');
  }

  const newRefreshToken = generateRefreshToken();
  const newHash = hashRefreshToken(newRefreshToken);
  const now = new Date();

  const claimed = await prisma.refreshSession.updateMany({
    where: { id: session.id, revokedAt: null },
    data: { revokedAt: now, replacedByTokenHash: newHash },
  });
  if (claimed.count === 0) {
    await prisma.refreshSession.updateMany({
      where: { familyId: session.familyId, revokedAt: null },
      data: { revokedAt: now },
    });
    throw unauthorized('REFRESH_TOKEN_REUSED', 'Refresh token has already been used. Please sign in again.');
  }

  await prisma.refreshSession.create({
    data: {
      userId: session.userId,
      tokenHash: newHash,
      familyId: session.familyId,
      expiresAt: refreshExpiry(),
      ip: context.ip ?? null,
      userAgent: context.userAgent?.slice(0, 300) ?? null,
    },
  });

  return {
    tokens: {
      token: signAccessToken(session.user),
      refreshToken: newRefreshToken,
      expiresIn: env.JWT_ACCESS_TTL_SECONDS,
    },
    user: session.user,
  };
}

/** Revoke the presented refresh session (idempotent). */
export async function revokeRefreshToken(rawToken: string): Promise<void> {
  await prisma.refreshSession.updateMany({
    where: { tokenHash: hashRefreshToken(rawToken), revokedAt: null },
    data: { revokedAt: new Date() },
  });
}

/** Revoke every active refresh session of a user. */
export async function revokeAllSessions(userId: string): Promise<void> {
  await prisma.refreshSession.updateMany({
    where: { userId, revokedAt: null },
    data: { revokedAt: new Date() },
  });
}
