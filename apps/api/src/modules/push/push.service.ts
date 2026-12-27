import { DomainError } from '@krikbuzz/database';
import { prisma } from '@krikbuzz/database';
import { createRequire } from 'node:module';
const webpush: typeof import('web-push') = createRequire(__filename)('web-push');
import { logger } from '../../logger';

let vapidPublicKey: string | null = null;
let vapidPrivateKey: string | null = null;

export function ensureVapid(): { publicKey: string; privateKey: string } {
  if (vapidPublicKey && vapidPrivateKey) return { publicKey: vapidPublicKey, privateKey: vapidPrivateKey };
  const pub = process.env.VAPID_PUBLIC_KEY;
  const priv = process.env.VAPID_PRIVATE_KEY;
  if (pub && priv) {
    vapidPublicKey = pub;
    vapidPrivateKey = priv;
  } else {
    const keys = webpush.generateVAPIDKeys();
    vapidPublicKey = keys.publicKey;
    vapidPrivateKey = keys.privateKey;
    logger.warn('VAPID keys not configured; generated ephemeral keys. Set VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY for stable push.');
  }
  webpush.setVapidDetails(process.env.VAPID_SUBJECT || 'mailto:admin@krikbuzz.test', vapidPublicKey, vapidPrivateKey);
  return { publicKey: vapidPublicKey, privateKey: vapidPrivateKey };
}

export function getVapidPublicKey(): string {
  return ensureVapid().publicKey;
}

export function isPushEndpoint(endpoint: string): boolean {
  try {
    const url = new URL(endpoint);
    return url.protocol === 'https:' && !url.port && !url.username && !url.password && !url.hash &&
      url.pathname.length > 1 && ['fcm.googleapis.com', 'updates.push.services.mozilla.com',
        'web.push.apple.com', 'wns.windows.com'].some(host => url.hostname === host ||
          (host === 'wns.windows.com' && url.hostname.endsWith('.' + host)));
  } catch { return false; }
}

export async function subscribe(userId: string, endpoint: string, p256dh: string, auth: string) {
  if (!isPushEndpoint(endpoint)) throw new DomainError('INVALID_ENDPOINT', 'Unsupported push service', 400);
  const existing = await prisma.pushSubscription.upsert({
    where: { endpoint },
    create: { userId, endpoint, p256dh, auth },
    update: {},
    select: { id: true, userId: true },
  });
  if (existing.userId !== userId) throw new DomainError('ENDPOINT_IN_USE', 'Subscription belongs to another account', 409);
  return prisma.pushSubscription.update({ where: { id: existing.id }, data: { p256dh, auth }, select: { id: true } });
}

export async function unsubscribe(userId: string, endpoint: string) {
  await prisma.pushSubscription.deleteMany({ where: { endpoint, userId } });
  return { ok: true };
}

export async function getPreferences(userId: string) {
  let pref = await prisma.notificationPreference.findUnique({ where: { userId } });
  if (!pref) pref = await prisma.notificationPreference.create({ data: { userId } });
  return pref;
}

export async function updatePreferences(userId: string, data: { wickets?: boolean; inningsEnd?: boolean; matchResult?: boolean }) {
  return prisma.notificationPreference.upsert({
    where: { userId },
    create: { userId, ...data },
    update: data,
  });
}

export async function dispatchPush(
  userIds: string[],
  payload: { title: string; body: string; url?: string; tag?: string },
): Promise<{ sent: number; failed: number; removed: number }> {
  if (userIds.length === 0) return { sent: 0, failed: 0, removed: 0 };
  ensureVapid();
  const subs = await prisma.pushSubscription.findMany({ where: { userId: { in: userIds } } });
  let sent = 0, failed = 0, removed = 0;
  for (const sub of subs) {
    if (!isPushEndpoint(sub.endpoint)) { failed++; continue; }
    try {
      await webpush.sendNotification(
        { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
        JSON.stringify(payload),
      );
      sent += 1;
    } catch (e: any) {
      const status = e?.statusCode;
      if (status === 404 || status === 410) {
        await prisma.pushSubscription.delete({ where: { id: sub.id } }).catch(() => undefined);
        removed += 1;
      } else {
        failed += 1;
        logger.warn({ err: e?.message, status }, 'Push delivery failed');
      }
    }
  }
  return { sent, failed, removed };
}

export async function notifyWicket(
  ball: {
    eventType?: string;
    totalRuns?: number;
    scoreRuns?: number;
    scoreWickets?: number;
    score?: { runs?: number; wickets?: number; overs?: string };
    over?: number;
    ballInOver?: number;
  },
  matchPublicId: string,
) {
  // Subscribers receive wicket pushes by default; only an explicit opt-out disables them.
  const subs = await prisma.pushSubscription.findMany({
    select: { userId: true, user: { select: { notificationPreference: { select: { wickets: true } } } } },
  });
  const userIds = [...new Set(subs.filter((s) => s.user.notificationPreference?.wickets !== false).map((s) => s.userId))];
  const runs = ball.score?.runs ?? ball.scoreRuns ?? 0;
  const wickets = ball.score?.wickets ?? ball.scoreWickets ?? 0;
  const overs = ball.score?.overs ?? `${ball.over ?? 0}.${ball.ballInOver ?? 0}`;
  return dispatchPush(userIds, {
    title: 'Wicket!',
    body: `${ball.eventType ?? 'WICKET'} · ${runs}/${wickets} at ${overs}`,
    url: `/matches/${matchPublicId}`,
    tag: `wicket-${matchPublicId}-${ball.over}-${ball.ballInOver}`,
  });
}
