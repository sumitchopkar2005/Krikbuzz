import bcrypt from 'bcrypt';
import { prisma } from '@krikbuzz/database';
import type { AuthResponseDto, AuthUserDto, PreferencesDto } from '@krikbuzz/contracts';
import { env } from '../../config/env';
import { badRequest, conflict, notFound, unauthorized } from '../../utils/errors';
import { writeAuditLog } from '../../services/audit';
import {
  issueTokens,
  revokeAllSessions,
  rotateRefreshToken,
  type IssuedTokens,
  type TokenContext,
} from './token.service';

export interface UserRecord {
  id: string;
  email: string;
  name: string;
  role: 'fan' | 'admin';
  createdAt: Date;
  updatedAt: Date;
}

interface PreferenceRecord {
  theme: string;
  notificationsEnabled: boolean;
  liveRefreshEnabled: boolean;
  favouriteTeamId: string | null;
}

export function toPreferencesDto(preferences: PreferenceRecord | null | undefined): PreferencesDto {
  const theme = preferences?.theme === 'light' || preferences?.theme === 'dark' ? preferences.theme : 'system';
  return {
    theme,
    notificationsEnabled: preferences?.notificationsEnabled ?? true,
    liveRefreshEnabled: preferences?.liveRefreshEnabled ?? true,
    favouriteTeamId: preferences?.favouriteTeamId ?? null,
  };
}

export function toAuthUserDto(user: UserRecord): AuthUserDto {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    createdAt: user.createdAt.toISOString(),
  };
}

function authResponse(user: UserRecord, tokens: IssuedTokens): AuthResponseDto {
  return {
    token: tokens.token,
    refreshToken: tokens.refreshToken,
    expiresIn: tokens.expiresIn,
    user: toAuthUserDto(user),
  };
}

// A fixed hash used to equalise timing when the email does not exist.
const DUMMY_HASH = bcrypt.hashSync('krikbuzz-dummy-password-not-a-real-account', env.BCRYPT_ROUNDS);

/**
 * Create a fan account. The role is always `fan`: any role supplied by a client
 * is rejected by the strict schema or ignored, never applied.
 */
export async function signup(
  input: { email: string; password: string; name: string },
  context: TokenContext & { requestId?: string },
): Promise<{ response: AuthResponseDto; userId: string }> {
  const existing = await prisma.user.findUnique({ where: { email: input.email }, select: { id: true } });
  if (existing) throw conflict('EMAIL_TAKEN', 'An account with this email already exists');

  const passwordHash = await bcrypt.hash(input.password, env.BCRYPT_ROUNDS);
  const user = await prisma.user.create({
    data: {
      email: input.email,
      name: input.name,
      passwordHash,
      role: 'fan',
      preferences: { create: {} },
    },
  });
  const tokens = await issueTokens(user, context);
  void writeAuditLog({
    actorId: user.id,
    action: 'auth.signup',
    entityType: 'user',
    entityId: user.id,
    ip: context.ip,
    requestId: context.requestId,
  });
  return { response: authResponse(user, tokens), userId: user.id };
}

export async function login(
  input: { email: string; password: string },
  context: TokenContext & { requestId?: string },
): Promise<AuthResponseDto> {
  const user = await prisma.user.findUnique({ where: { email: input.email } });
  const passwordOk = await bcrypt.compare(input.password, user?.passwordHash ?? DUMMY_HASH);
  if (!user || !passwordOk) {
    throw unauthorized('INVALID_CREDENTIALS', 'Invalid email or password');
  }
  const tokens = await issueTokens(user, context);
  void writeAuditLog({
    actorId: user.id,
    action: 'auth.login',
    entityType: 'user',
    entityId: user.id,
    ip: context.ip,
    requestId: context.requestId,
  });
  return authResponse(user, tokens);
}

export async function refresh(rawToken: string, context: TokenContext): Promise<AuthResponseDto> {
  const { tokens, user } = await rotateRefreshToken(rawToken, context);
  return authResponse(user, tokens);
}

export async function changePassword(
  userId: string,
  input: { currentPassword: string; newPassword: string },
  context: TokenContext & { requestId?: string },
): Promise<AuthResponseDto> {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) throw unauthorized('UNAUTHORIZED', 'Authentication required');
  const ok = await bcrypt.compare(input.currentPassword, user.passwordHash);
  if (!ok) throw badRequest('INVALID_CURRENT_PASSWORD', 'Current password is incorrect');
  if (input.currentPassword === input.newPassword) {
    throw badRequest('PASSWORD_UNCHANGED', 'New password must be different from the current password');
  }
  const passwordHash = await bcrypt.hash(input.newPassword, env.BCRYPT_ROUNDS);
  await prisma.user.update({ where: { id: user.id }, data: { passwordHash } });
  // Every existing refresh session is revoked; the caller receives a fresh session.
  await revokeAllSessions(user.id);
  const tokens = await issueTokens(user, context);
  void writeAuditLog({
    actorId: user.id,
    action: 'auth.password_changed',
    entityType: 'user',
    entityId: user.id,
    ip: context.ip,
    requestId: context.requestId,
  });
  return authResponse(user, tokens);
}

export async function getMe(userId: string): Promise<AuthUserDto & { preferences: PreferencesDto }> {
  const user = await prisma.user.findUnique({ where: { id: userId }, include: { preferences: true } });
  if (!user) throw unauthorized('UNAUTHORIZED', 'Authentication required');
  return { ...toAuthUserDto(user), preferences: toPreferencesDto(user.preferences) };
}

export async function updateProfile(
  userId: string,
  input: { name?: string; email?: string },
): Promise<AuthUserDto & { preferences: PreferencesDto }> {
  const user = await prisma.user.findUnique({ where: { id: userId }, include: { preferences: true } });
  if (!user) throw unauthorized('UNAUTHORIZED', 'Authentication required');
  if (input.email && input.email !== user.email) {
    const taken = await prisma.user.findUnique({ where: { email: input.email }, select: { id: true } });
    if (taken) throw conflict('EMAIL_TAKEN', 'An account with this email already exists');
  }
  const updated = await prisma.user.update({
    where: { id: userId },
    data: {
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.email !== undefined ? { email: input.email } : {}),
    },
    include: { preferences: true },
  });
  return { ...toAuthUserDto(updated), preferences: toPreferencesDto(updated.preferences) };
}

export async function updatePreferences(
  userId: string,
  input: {
    theme?: 'light' | 'dark' | 'system';
    notificationsEnabled?: boolean;
    liveRefreshEnabled?: boolean;
    favouriteTeamId?: string | null;
  },
): Promise<PreferencesDto> {
  if (input.favouriteTeamId) {
    const team = await prisma.team.findUnique({ where: { id: input.favouriteTeamId }, select: { id: true } });
    if (!team) throw notFound('TEAM_NOT_FOUND', 'The selected team does not exist');
  }
  const preferences = await prisma.userPreference.upsert({
    where: { userId },
    create: {
      userId,
      theme: input.theme ?? 'system',
      notificationsEnabled: input.notificationsEnabled ?? true,
      liveRefreshEnabled: input.liveRefreshEnabled ?? true,
      favouriteTeamId: input.favouriteTeamId ?? null,
    },
    update: {
      ...(input.theme !== undefined ? { theme: input.theme } : {}),
      ...(input.notificationsEnabled !== undefined ? { notificationsEnabled: input.notificationsEnabled } : {}),
      ...(input.liveRefreshEnabled !== undefined ? { liveRefreshEnabled: input.liveRefreshEnabled } : {}),
      ...(input.favouriteTeamId !== undefined ? { favouriteTeamId: input.favouriteTeamId } : {}),
    },
  });
  return toPreferencesDto(preferences);
}
