import { prisma } from '@krikbuzz/database';
import { DomainError } from '@krikbuzz/database';
import { askMatch } from '../../services/ai';


export async function ask(matchId: string, question: string): Promise<{ answer: string }> {
  const facts = await prisma.$transaction(async tx => {
  const match = await tx.match.findFirst({ where: { OR: [{ publicId: matchId }, { id: matchId }] } });
  if (!match) throw new DomainError('MATCH_NOT_FOUND', 'Match not found', 404);
  const cycle = await tx.matchCycle.findFirst({ where: { matchId: match.id }, orderBy: { cycleNumber: 'desc' } });
  if (!cycle) throw new DomainError('NO_CYCLE', 'No cycle', 404);
  const state = cycle.state as any;
  const innings = state.innings?.[state.currentInningsIndex ?? 0];
  const balls = await tx.ball.findMany({ where: { cycleId: cycle.id }, orderBy: { seq: 'asc' } });
  const battingStats = innings
    ? await tx.battingStatistics.findMany({ where: { cycleId: cycle.id, inningsNumber: innings.number }, orderBy: { runs: 'desc' }, take: 3 })
    : [];
  const bowlingStats = innings
    ? await tx.bowlingStatistics.findMany({ where: { cycleId: cycle.id, inningsNumber: innings.number }, orderBy: [{ wickets: 'desc' }, { runsConceded: 'asc' }], take: 3 })
    : [];
  const playerIds = [...new Set([...battingStats.map((b) => b.playerId), ...bowlingStats.map((b) => b.playerId)])];
  const players = playerIds.length ? await tx.player.findMany({ where: { id: { in: playerIds } }, select: { id: true, fullName: true } }) : [];
  const nameOf = new Map(players.map((p) => [p.id, p.fullName]));

  const inningsBalls = innings ? balls.filter((b) => b.inningsNumber === innings.number) : [];
  const currentOver = inningsBalls.filter((b) => b.over === (innings?.legalBalls ? Math.floor(innings.legalBalls / 6) + 1 : 1));
  const lastOverNumber = Math.floor((innings?.legalBalls ?? 0) / 6);
  const lastOverBalls = inningsBalls.filter((b) => b.over === lastOverNumber);
  const lastOverRuns = lastOverBalls.reduce((s, b) => s + b.totalRuns, 0);
  const fours = inningsBalls.filter((b) => b.eventType === 'FOUR').length;
  const sixes = inningsBalls.filter((b) => b.eventType === 'SIX').length;

  const partnership = innings?.partnerships?.find((p: { unbroken: boolean }) => p.unbroken);
  return [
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
    lastOverNumber ? `Last completed over (over ${lastOverNumber}): ${lastOverRuns} runs` : '',
    currentOver.length ? `Current over so far: ${currentOver.reduce((s, b) => s + b.totalRuns, 0)} runs` : '',
    `Total deliveries recorded in cycle: ${balls.length}`,
    `Last ball sequence number: ${match.lastSeq}`,
  ].filter(Boolean);
  }, { isolationLevel: 'RepeatableRead' });
  const refusal = 'That information is not available in the recorded match data.';
  const q = question.toLowerCase().trim().replace(/[?.!]+$/, '').replace(/^(what is |what's |who is |who's |show me |tell me |what was |how many |who has )?(the )?/, '');
  const intents: [RegExp, string][] = [
    [/^(current |live |match )?score( now| so far)?$/, 'Innings:'],
    [/^(top scorer|top batter|leading run scorer|scored the most runs)$/, 'Top batters:'],
    [/^(best bowler|top bowler|most wickets|taken the most wickets)$/, 'Top bowlers:'],
    [/^(current )?run rate$/, 'Run rate:'],
    [/^(required run rate|rrr)$/, 'Required run rate:'],
    [/^(runs (needed|required)( to win)?)$/, 'Runs required'],
    [/^target$/, 'Target:'],
    [/^balls (left|remaining)$/, 'Balls remaining:'],
    [/^(runs (were scored )?(in |off )(the )?)?(last|previous)( completed)? over( runs)?$/, 'Last completed'],
    [/^(current |this )over( runs)?$/, 'Current over'],
    [/^(current )?partnership$/, 'Current partnership'],
    [/^(boundaries|fours|sixes)( so far)?$/, 'Boundaries'],
  ];
  const prefix = intents.find(([pattern]) => pattern.test(q))?.[1];
  if (!prefix) return { answer: refusal };
  const fact = facts.find(line => line.startsWith(prefix));
  if (!fact || fact.endsWith('N/A')) return { answer: refusal };
  // Only complete verified sentences may leave the service.
  const variants = [fact, 'In this match, ' + fact, 'Recorded figures: ' + fact];
  const selected = await askMatch(question, variants.join('\n'));
  return { answer: variants.includes(selected) ? selected : fact };
}
