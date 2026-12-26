import { prisma } from '@krikbuzz/database';
import { DomainError } from '@krikbuzz/database';
import { askMatch } from '../../services/ai';

async function resolveMatch(identifier: string) {
  const m = await prisma.match.findFirst({ where: { OR: [{ publicId: identifier }, { id: identifier }] } });
  if (!m) throw new DomainError('MATCH_NOT_FOUND', 'Match not found', 404);
  return m;
}

export async function ask(matchId: string, question: string): Promise<{ answer: string }> {
  const match = await resolveMatch(matchId);
  const cycle = await prisma.matchCycle.findFirst({ where: { matchId: match.id }, orderBy: { cycleNumber: 'desc' } });
  if (!cycle) throw new DomainError('NO_CYCLE', 'No cycle', 404);
  const state = cycle.state as any;
  const innings = state.innings?.[state.currentInningsIndex ?? 0];
  // gather facts
  const balls = await prisma.ball.findMany({ where: { cycleId: cycle.id }, orderBy: { seq: 'asc' } });
  const topScorer = Object.entries(innings?.batting || {}).sort((a: any, b: any) => b[1].runs - a[1].runs)[0];
  const facts = [
    `Match status: ${match.status}`,
    `Cycle: ${cycle.cycleNumber}`,
    `Innings: ${innings?.number}, score ${innings?.totalRuns}/${innings?.wickets} in ${innings?.legalBalls} balls`,
    `Run rate: ${innings?.totalRuns && innings?.legalBalls ? (innings.totalRuns * 6 / innings.legalBalls).toFixed(2) : 'N/A'}`,
    `Target: ${innings?.target ?? 'N/A'}`,
    topScorer ? `Top scorer runs: ${(topScorer[1] as any).runs}` : '',
    `Total balls recorded: ${balls.length}`,
    `Last seq: ${match.lastSeq}`,
  ].filter(Boolean).join('\n');
  const answer = await askMatch(question, facts);
  return { answer };
}
