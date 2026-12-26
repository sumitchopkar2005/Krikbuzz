import type { Prisma } from '@prisma/client';
import { prisma } from '@krikbuzz/database';

export interface AuditInput {
  actorId: string | null;
  action: string;
  entityType?: string | null;
  entityId?: string | null;
  metadata?: Record<string, unknown> | null;
  ip?: string | null;
  requestId?: string | null;
}

/**
 * Write an audit log entry. Audit failures are swallowed by callers so that a
 * logging problem never breaks the primary action; they are still persisted in
 * the same process normally.
 */
export async function writeAuditLog(input: AuditInput): Promise<void> {
  try {
    await prisma.auditLog.create({
      data: {
        actorId: input.actorId,
        action: input.action,
        entityType: input.entityType ?? null,
        entityId: input.entityId ?? null,
        metadata: (input.metadata ?? undefined) as Prisma.InputJsonValue | undefined,
        ip: input.ip ?? null,
        requestId: input.requestId ?? null,
      },
    });
  } catch {
    // Never fail the user action because of an audit write.
  }
}
