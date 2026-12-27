import { prisma } from '@krikbuzz/database';
import { DomainError } from '@krikbuzz/database';
import { moderateText } from '../../services/ai';
import { redisService } from '../../services/redis';

async function resolveMatch(identifier: string) {
  const m = await prisma.match.findFirst({ where: { OR: [{ publicId: identifier }, { id: identifier }] } });
  if (!m) throw new DomainError('MATCH_NOT_FOUND', 'Match not found', 404);
  return m;
}

const memoryCounters = new Map<string, number[]>();

async function findRestriction(userId: string, matchInternalId: string) {
  const now = new Date();
  return prisma.userMute.findFirst({
    where: {
      userId,
      mutedUntil: { gt: now },
      OR: [{ matchId: null }, { matchId: matchInternalId }],
    },
    orderBy: { mutedUntil: 'desc' },
  });
}

export async function sendMessage(matchId: string, userId: string, text: string) {
  const match = await resolveMatch(matchId);
  const trimmed = text.trim().slice(0, 500);
  if (!trimmed) throw new DomainError('EMPTY_MESSAGE', 'Message cannot be empty', 422);

  // Mute and suspension enforcement.
  const restriction = await findRestriction(userId, match.id);
  if (restriction) {
    const code = restriction.matchId === null ? 'USER_SUSPENDED' : 'USER_MUTED';
    const message = code === 'USER_SUSPENDED' ? 'Your account is suspended from chat' : 'You are muted in this match';
    throw new DomainError(code, restriction.reason || message, 403);
  }

  // rate limit: 5 messages in any rolling 10 seconds per user (atomic, shared via Redis)
  const windowMs = 10_000;
  const maxMessages = 5;
  const counterKey = `chat:rl:${userId}`;
  const rl = await redisService.slidingWindowLimit(counterKey, windowMs, maxMessages);
  let current: number;
  if (rl === null) {
    if (redisService.enabled) throw new DomainError('CHAT_UNAVAILABLE', 'Chat rate limiter unavailable', 503);
    const now = Date.now();
    const recent = (memoryCounters.get(counterKey) ?? []).filter(t => t > now - windowMs);
    current = recent.length + 1;
    if (current <= maxMessages) recent.push(now);
    memoryCounters.set(counterKey, recent);
    if (memoryCounters.size > 10000) {
      for (const [key, times] of memoryCounters) if ((times.at(-1) ?? 0) <= now - windowMs) memoryCounters.delete(key);
    }
  } else {
    current = rl.count;
    if (!rl.allowed) {
      throw new DomainError('RATE_LIMITED', 'Too many messages', 429);
    }
  }
  if (current > maxMessages) {
    throw new DomainError('RATE_LIMITED', 'Too many messages', 429);
  }

  // moderation: if the AI provider is configured and fails, do not publish.
  const mod = await moderateText(trimmed);
  if (!mod.allowed) {
    await prisma.auditLog.create({
      data: { actorId: userId, action: 'chat.moderated', entityType: 'chat', metadata: { category: mod.category, reason: mod.reason } as any },
    });
    if (mod.unavailable) {
      throw new DomainError('MODERATION_UNAVAILABLE', mod.reason || 'Moderation service is unavailable', 503);
    }
    throw new DomainError('MESSAGE_REJECTED', mod.reason || 'Message rejected', 422);
  }

  const msg = await prisma.chatMessage.create({
    data: { matchId: match.id, userId, text: trimmed, moderated: true },
  });
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { name: true } });
  const payload = {
    type: 'chat',
    matchId: match.publicId,
    messageId: msg.id,
    userId,
    displayName: user?.name || 'Fan',
    text: trimmed,
    timestamp: msg.createdAt.toISOString(),
  };
  await redisService.publish(`krikbuzz:events:match:${match.publicId}`, payload);
  return payload;
}

export async function getChatHistory(matchId: string, _before?: string, limit = 50) {
  const match = await resolveMatch(matchId);
  const rows = await prisma.chatMessage.findMany({
    where: { matchId: match.id },
    orderBy: { createdAt: 'desc' },
    take: limit,
    include: { user: { select: { name: true } } },
  });
  return rows.reverse().map((r) => ({
    id: r.id,
    userId: r.userId,
    displayName: r.user.name,
    text: r.text,
    timestamp: r.createdAt.toISOString(),
  }));
}

export async function reportMessage(messageId: string, reporterId: string, reason?: string) {
  const msg = await prisma.chatMessage.findUnique({ where: { id: messageId } });
  if (!msg) throw new DomainError('NOT_FOUND', 'Message not found', 404);
  await prisma.chatReport.create({ data: { messageId, reporterId, reason } });
  return { ok: true };
}

export async function removeMessage(messageId: string, actorId: string) {
  const msg = await prisma.chatMessage.findUnique({ where: { id: messageId } });
  if (!msg) throw new DomainError('NOT_FOUND', 'Message not found', 404);
  await prisma.chatMessage.delete({ where: { id: messageId } });
  await prisma.auditLog.create({ data: { actorId, action: 'chat.remove', entityType: 'chat', entityId: messageId } });
  return { ok: true };
}

export async function muteUser(actorId: string, matchIdentifier: string, targetUserId: string, minutes: number, reason?: string) {
  const match = await resolveMatch(matchIdentifier);
  const target = await prisma.user.findUnique({ where: { id: targetUserId }, select: { id: true } });
  if (!target) throw new DomainError('USER_NOT_FOUND', 'User not found', 404);
  const mutedUntil = new Date(Date.now() + Math.max(1, minutes) * 60_000);
  const mute = await prisma.userMute.create({
    data: { userId: targetUserId, matchId: match.id, mutedUntil, reason: reason ?? null },
  });
  await prisma.auditLog.create({
    data: { actorId, action: 'chat.mute', entityType: 'chat', entityId: targetUserId, metadata: { matchId: match.publicId, minutes, reason: reason ?? null } as any },
  });
  return { muteId: mute.id, userId: targetUserId, mutedUntil: mutedUntil.toISOString(), scope: 'match' };
}

export async function suspendUser(actorId: string, targetUserId: string, minutes: number, reason?: string) {
  const target = await prisma.user.findUnique({ where: { id: targetUserId }, select: { id: true } });
  if (!target) throw new DomainError('USER_NOT_FOUND', 'User not found', 404);
  const suspendedUntil = new Date(Date.now() + Math.max(1, minutes) * 60_000);
  const mute = await prisma.userMute.create({
    data: { userId: targetUserId, matchId: null, mutedUntil: suspendedUntil, reason: reason ? `suspended: ${reason}` : 'suspended' },
  });
  await prisma.auditLog.create({
    data: { actorId, action: 'chat.suspend', entityType: 'chat', entityId: targetUserId, metadata: { minutes, reason: reason ?? null } as any },
  });
  return { suspensionId: mute.id, userId: targetUserId, suspendedUntil: suspendedUntil.toISOString(), scope: 'global' };
}

export async function liftRestriction(actorId: string, targetUserId: string, action: 'unmute' | 'unsuspend', matchIdentifier?: string) {
  const matchId = action === 'unmute' ? (await resolveMatch(matchIdentifier ?? '')).id : null;
  const result = await prisma.userMute.deleteMany({ where: { userId: targetUserId, matchId, mutedUntil: { gt: new Date() } } });
  await prisma.auditLog.create({
    data: { actorId, action: `chat.${action}`, entityType: 'chat', entityId: targetUserId, metadata: { removed: result.count } as any },
  });
  return { ok: true, removed: result.count };
}

export async function listReports() {
  const reports = await prisma.chatReport.findMany({ orderBy: { createdAt: 'desc' }, take: 100 });
  return { reports };
}

export async function listRestrictions() {
  const rows = await prisma.userMute.findMany({ where: { mutedUntil: { gt: new Date() } }, orderBy: { mutedUntil: 'desc' }, take: 100 });
  return { restrictions: rows };
}
