import type { Request, RequestHandler, Response } from 'express';
import { env } from '../../config/env';
import { forbidden } from '../../utils/errors';
import { bodyOf } from '../../middleware/validate';
import * as authService from './auth.service';
import { REFRESH_COOKIE_NAME, revokeRefreshToken } from './token.service';

export function clientContext(req: Request): { ip: string | null; userAgent: string | null; requestId: string } {
  return {
    ip: req.ip ?? null,
    userAgent: typeof req.headers['user-agent'] === 'string' ? req.headers['user-agent'] : null,
    requestId: req.requestId,
  };
}

function cookieOptions(res: Response) {
  // Secure cookies are always used on HTTPS requests (including via the TLS proxy),
  // even when the local .env keeps COOKIE_SECURE=false for plain-HTTP development.
  return {
    httpOnly: true,
    secure: env.COOKIE_SECURE || res.req.secure,
    sameSite: 'lax' as const,
    path: '/api/auth',
  };
}

export function setRefreshCookie(res: Response, refreshToken: string): void {
  res.cookie(REFRESH_COOKIE_NAME, refreshToken, {
    ...cookieOptions(res),
    maxAge: env.REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000,
  });
}

export function clearRefreshCookie(res: Response): void {
  res.clearCookie(REFRESH_COOKIE_NAME, cookieOptions(res));
}

/**
 * Refresh token can come from the JSON body (non-browser clients) or the
 * httpOnly cookie (browser). Cookie based calls are checked against the allowed
 * web origin as CSRF defence in depth on top of SameSite=Lax.
 */
function readRefreshToken(req: Request, allowCookie = true): { token: string | null; fromCookie: boolean } {
  const body = (req.validatedBody ?? {}) as { refreshToken?: string };
  if (body.refreshToken) return { token: body.refreshToken, fromCookie: false };
  if (!allowCookie) return { token: null, fromCookie: false };
  const cookie = (req.cookies as Record<string, unknown> | undefined)?.[REFRESH_COOKIE_NAME];
  if (typeof cookie === 'string' && cookie.length >= 10) return { token: cookie, fromCookie: true };
  return { token: null, fromCookie: false };
}

function assertTrustedOrigin(req: Request, fromCookie: boolean): void {
  if (!fromCookie) return;
  const origin = req.headers.origin;
  if (!origin) return;
  const allowed = new Set([env.WEB_ORIGIN]);
  // Same-origin requests through Nginx (local or the public tunnel) are always allowed.
  if (env.NODE_ENV !== 'production' && req.headers.host) {
    allowed.add(`http://${req.headers.host}`);
    allowed.add(`https://${req.headers.host}`);
  }
  if (env.NODE_ENV !== 'production') {
    allowed.add('http://127.0.0.1:3000');
    allowed.add('http://localhost:3000');
    allowed.add('http://127.0.0.1:4000');
    allowed.add('http://localhost:4000');
  }
  if (!allowed.has(origin)) {
    throw forbidden('CSRF_REJECTED', 'Request origin is not allowed for cookie based authentication');
  }
}

export const signupController: RequestHandler = async (req, res) => {
  const input = bodyOf<{ email: string; password: string; name: string }>(req);
  const { response, userId } = await authService.signup(input, clientContext(req));
  setRefreshCookie(res, response.refreshToken);
  req.user = {
    id: userId,
    email: response.user.email,
    name: response.user.name,
    role: response.user.role,
  };
  res.status(201).json(response);
};

export const loginController: RequestHandler = async (req, res) => {
  const input = bodyOf<{ email: string; password: string }>(req);
  const response = await authService.login(input, clientContext(req));
  setRefreshCookie(res, response.refreshToken);
  res.status(200).json(response);
};

export const refreshController: RequestHandler = async (req, res) => {
  const { token, fromCookie } = readRefreshToken(req);
  assertTrustedOrigin(req, fromCookie);
  if (!token) {
    clearRefreshCookie(res);
    res.status(401).json({ error: { code: 'REFRESH_TOKEN_MISSING', message: 'No refresh token was provided' } });
    return;
  }
  try {
    const response = await authService.refresh(token, clientContext(req));
    setRefreshCookie(res, response.refreshToken);
    res.status(200).json(response);
  } catch (error) {
    clearRefreshCookie(res);
    throw error;
  }
};

export const logoutController: RequestHandler = async (req, res) => {
  const { token, fromCookie } = readRefreshToken(req);
  try {
    assertTrustedOrigin(req, fromCookie);
  } catch {
    // Never leak details on logout; just clear the cookie.
    clearRefreshCookie(res);
    res.status(200).json({ success: true });
    return;
  }
  if (token) await revokeRefreshToken(token);
  clearRefreshCookie(res);
  res.status(200).json({ success: true });
};

export const changePasswordController: RequestHandler = async (req, res) => {
  const input = bodyOf<{ currentPassword: string; newPassword: string }>(req);
  const response = await authService.changePassword(req.user!.id, input, clientContext(req));
  // Password change invalidates every session; start a new cookie session for this client.
  setRefreshCookie(res, response.refreshToken);
  res.status(200).json({ success: true, ...response });
};

export const meController: RequestHandler = async (req, res) => {
  const user = await authService.getMe(req.user!.id);
  res.status(200).json({ user });
};
