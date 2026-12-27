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
  const balls = await prisma.ball.findMany({ where: { cycleId: cycle.id }, orderBy: { seq: 'asc' } });
  const battingStats = innings
    ? await prisma.battingStatistics.findMany({ where: { cycleId: cycle.id, inningsNumber: innings.number }, orderBy: { runs: 'desc' }, take: 3 })
    : [];
  const bowlingStats = innings
    ? await prisma.bowlingStatistics.findMany({ where: { cycleId: cycle.id, inningsNumber: innings.number }, orderBy: [{ wickets: 'desc' }, { runsConceded: 'asc' }], take: 3 })
    : [];
  const playerIds = [...new Set([...battingStats.map((b) => b.playerId), ...bowlingStats.map((b) => b.playerId)])];
  const players = playerIds.length ? await prisma.player.findMany({ where: { id: { in: playerIds } }, select: { id: true, fullName: true } }) : [];
  const nameOf = new Map(players.map((p) => [p.id, p.fullName]));

  const inningsBalls = innings ? balls.filter((b) => b.inningsNumber === innings.number) : [];
  const currentOver = inningsBalls.filter((b) => b.over === (innings?.legalBalls ? Math.floor(innings.legalBalls / 6) + 1 : 1));
  const lastOverNumber = Math.max(0, ...inningsBalls.map((b) => b.over));
  const lastOverBalls = inningsBalls.filter((b) => b.over === lastOverNumber && b.legalBall);
  const lastOverRuns = lastOverBalls.reduce((s, b) => s + b.totalRuns, 0);
  const fours = inningsBalls.filter((b) => b.eventType === 'FOUR').length;
  const sixes = inningsBalls.filter((b) => b.eventType === 'SIX').length;

  const partnership = state.partnerships?.find((p: any) => p.inningsNumber === innings?.number && p.unbroken) ||
    (innings?.partnership ? { runs: innings.partnership.runs, balls: innings.partnership.balls } : null);

  const facts = [
    `Match status: ${match.status}`,
    `Cycle: ${cycle.cycleNumber}`,
    `Innings: ${innings?.number}, score ${innings?.totalRuns}/${innings?.wickets} in ${Math.floor((innings?.legalBalls || 0) / 6)}.${(innings?.legalBalls || 0) % 6} overs`,
    `Run rate: ${innings?.legalBalls ? ((innings.totalRuns * 6) / innings.legalBalls).toFixed(2) : '0.00'}`,
    `Target: ${innings?.target ?? 'N/A'}`,
    innings?.target && innings?.totalRuns != null ? `Runs required to win: ${Math.max(0, innings.target - innings.totalRuns)}` : '',
    innings?.target && innings?.totalRuns != null && innings?.legalBalls != null
      ? `Balls remaining: ${Math.max(0, (match.oversPerInnings || 20) * 6 - innings.legalBalls)}`
      : '',
    innings?.target && innings?.totalRuns != null && innings?.legalBalls != null
      ? (() => {
          const ballsLeft = (match.oversPerInnings || 20) * 6 - innings.legalBalls;
          const runsNeeded = Math.max(0, innings.target - innings.totalRuns);
          return ballsLeft > 0 ? `Required run rate: ${((runsNeeded * 6) / ballsLeft).toFixed(2)}` : 'Required run rate: N/A';
        })()
      : '',
    partnership ? `Current partnership: ${partnership.runs} runs from ${partnership.balls} balls` : '',
    battingStats.length
      ? `Top batters: ${battingStats.map((b) => `${nameOf.get(b.playerId) || 'Batter'} ${b.runs} runs from ${b.balls} balls`).join('; ')}`
      : '',
    bowlingStats.length
      ? `Top bowlers: ${bowlingStats.map((b) => `${nameOf.get(b.playerId) || 'Bowler'} ${b.wickets} wicket(s) for ${b.runsConceded} runs`).join('; ')}`
      : '',
    `Boundaries in this innings: ${fours} fours and ${sixes} sixes`,
    `Last completed over (over ${lastOverNumber}): ${lastOverRuns} runs`,
    currentOver.length ? `Current over so far: ${currentOver.reduce((s, b) => s + b.totalRuns, 0)} runs` : '',
    `Total deliveries recorded in cycle: ${balls.length}`,
    `Last ball sequence number: ${match.lastSeq}`,
    'If the question asks for information not listed in these facts, refuse to answer and say the information is not available in the recorded match data.',
  ].filter(Boolean).join('\n');
  const answer = await askMatch(question, facts);
  // Entity/number grounding check: reject answers that invent numbers not in facts.
  const allowedNumbers = new Set((facts.match(/\d+(?:\.\d+)?/g) || []).map((n) => n));
  const answerNumbers = answer.match(/\d+(?:\.\d+)?/g) || [];
  const invented = answerNumbers.filter((n) => !allowedNumbers.has(n));
  if (invented.length > 0) {
    return { answer: 'That information is not available in the recorded match data.' };
  }
  return { answer };
}
