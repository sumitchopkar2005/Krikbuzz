import { prisma } from '@krikbuzz/database';
import { DomainError } from '@krikbuzz/database';
import { moderateText } from '../../services/ai';
import { redisService } from '../../services/redis';

async function resolveMatch(identifier: string) {
  const m = await prisma.match.findFirst({ where: { OR: [{ publicId: identifier }, { id: identifier }] } });
  if (!m) throw new DomainError('MATCH_NOT_FOUND', 'Match not found', 404);
  return m;
}

export async function rateLimitChat(_userId: string): Promise<boolean> {
  return true;
}

export async function sendMessage(matchId: string, userId: string, text: string) {
  const match = await resolveMatch(matchId);
  const trimmed = text.trim().slice(0, 500);
  if (!trimmed) throw new DomainError('EMPTY_MESSAGE', 'Message cannot be empty', 422);
  // rate limit: 5 messages per 10 seconds per user (atomic)
  const now = Date.now();
  const bucket = Math.floor(now / 10000);
  const counterKey = `chat:cnt:${userId}:${bucket}`;
  const current = await redisService.incr(counterKey, 15);
  if (current !== null && current > 5) {
    throw new DomainError('RATE_LIMITED', 'Too many messages', 429);
  }

  // moderation
  const mod = await moderateText(trimmed);
  if (!mod.allowed) {
    // audit log
    await prisma.auditLog.create({ data: { actorId: userId, action: 'chat.moderated', entityType: 'chat', metadata: { category: mod.category, reason: mod.reason } as any } });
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
  const where: any = { matchId: match.id };
  const rows = await prisma.chatMessage.findMany({
    where,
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
