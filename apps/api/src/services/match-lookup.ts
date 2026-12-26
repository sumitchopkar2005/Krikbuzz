import { prisma, DomainError } from '@krikbuzz/database';
import type { Prisma } from '@prisma/client';

/**
 * Matches can be addressed by their stable public ID ("demo") or by their
 * database ID. Returns the full record used by most match read endpoints.
 */
export async function resolveMatch(identifier: string) {
  const match = await prisma.match.findFirst({
    where: { OR: [{ publicId: identifier }, { id: identifier }] },
    include: {
      homeTeam: true,
      awayTeam: true,
      currentCycle: true,
      innings: { orderBy: { inningsNumber: 'asc' } },
    },
  });
  if (!match) {
    throw new DomainError('MATCH_NOT_FOUND', `Match "${identifier}" was not found`, 404);
  }
  return match;
}

export type ResolvedMatch = Prisma.MatchGetPayload<{
  include: {
    homeTeam: true;
    awayTeam: true;
    currentCycle: true;
    innings: true;
  };
}>;

/**
 * Resolve a match cycle: explicit cycleId (must belong to the match), otherwise
 * the current cycle, otherwise the most recent historical cycle.
 */
export async function resolveCycle(matchId: string, cycleId?: string | null) {
  if (cycleId) {
    const cycle = await prisma.matchCycle.findFirst({ where: { id: cycleId, matchId } });
    if (!cycle) throw new DomainError('CYCLE_NOT_FOUND', `Cycle "${cycleId}" was not found for this match`, 404);
    return cycle;
  }
  const match = await prisma.match.findUnique({
    where: { id: matchId },
    select: { currentCycleId: true, currentCycle: true },
  });
  if (!match) throw new DomainError('MATCH_NOT_FOUND', 'Match was not found', 404);
  if (match.currentCycle) return match.currentCycle;
  return prisma.matchCycle.findFirst({ where: { matchId }, orderBy: { cycleNumber: 'desc' } });
}
