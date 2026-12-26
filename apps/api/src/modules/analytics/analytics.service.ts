import { DomainError, prisma } from '@krikbuzz/database';

async function resolveMatch(identifier: string) {
  const m = await prisma.match.findFirst({ where: { OR: [{ publicId: identifier }, { id: identifier }] } });
  if (!m) throw new DomainError('MATCH_NOT_FOUND', 'Match not found', 404);
  return m;
}

/**
 * Deterministic win probability estimate.
 *
 * Model (documented, no randomness):
 * - Completed match: 100% for the winner, 0% otherwise.
 * - Second innings chase: logistic score s = 0.12*wicketsRemaining + 0.015*ballsRemaining - 0.06*runsRemaining.
 *   Batting team probability = 1 / (1 + e^-s), clamped to 1..99.
 * - First innings or innings break: batting team probability = 1 / (1 + e^(-(0.35*(runRate - 8.0)))).
 * Values are estimates only and are derived from persisted match state.
 */
export async function getWinProbability(matchId: string, cycleId?: string) {
  const match = await resolveMatch(matchId);
  const cycle = cycleId
    ? await prisma.matchCycle.findFirst({ where: { id: cycleId, matchId: match.id } })
    : await prisma.matchCycle.findFirst({ where: { matchId: match.id }, orderBy: { cycleNumber: 'desc' } });
  if (!cycle) throw new DomainError('NO_CYCLE', 'No cycle found', 404);
  const state = cycle.state as any;
  const inningsList = state.innings || [];
  const idx = state.currentInningsIndex ?? inningsList.length - 1;
  const innings = inningsList[idx];
  if (!innings) return { matchId: match.publicId, cycleId: cycle.id, status: match.status, estimate: null, model: 'no innings' };

  if (state.result || match.status === 'COMPLETED') {
    return {
      matchId: match.publicId,
      cycleId: cycle.id,
      status: 'completed',
      estimate: { battingTeamProbability: state.result?.winnerTeamId === innings.battingTeamId ? 100 : 0, bowlingTeamProbability: state.result?.winnerTeamId === innings.battingTeamId ? 0 : 100 },
      model: 'completed match outcome',
      inputs: { inningsNumber: innings.number },
    };
  }

  const totalRuns = innings.totalRuns ?? 0;
  const legalBalls = innings.legalBalls ?? 0;
  const runRate = legalBalls > 0 ? (totalRuns * 6) / legalBalls : 0;
  const maxBalls = (match.oversPerInnings || 20) * 6;
  const ballsRemaining = Math.max(0, maxBalls - legalBalls);
  const wicketsRemaining = Math.max(0, 10 - (innings.wickets ?? 0));

  let prob: number;
  let model: string;
  if (innings.number >= 2 && innings.target) {
    const runsRemaining = Math.max(0, innings.target - totalRuns);
    const s = 0.12 * wicketsRemaining + 0.015 * ballsRemaining - 0.06 * runsRemaining;
    prob = 100 / (1 + Math.exp(-s));
    model = 'chase logistic: s = 0.12*wicketsRemaining + 0.015*ballsRemaining - 0.06*runsRemaining';
  } else {
    const s = 0.35 * (runRate - 8.0);
    prob = 100 / (1 + Math.exp(-s));
    model = 'first-innings logistic: s = 0.35*(runRate - 8.0)';
  }
  const clamped = Math.max(1, Math.min(99, Math.round(prob)));
  return {
    matchId: match.publicId,
    cycleId: cycle.id,
    status: match.status,
    estimate: {
      battingTeamId: innings.battingTeamId,
      battingTeamProbability: clamped,
      bowlingTeamProbability: 100 - clamped,
      label: 'Estimated win probability',
    },
    model,
    inputs: {
      inningsNumber: innings.number,
      runs: totalRuns,
      wickets: innings.wickets ?? 0,
      legalBalls,
      runRate: Number(runRate.toFixed(2)),
      target: innings.target ?? null,
      runsRemaining: innings.target ? Math.max(0, innings.target - totalRuns) : null,
      ballsRemaining,
      wicketsRemaining,
    },
  };
}

export async function getInningsSummary(matchId: string, cycleId?: string) {
  const match = await resolveMatch(matchId);
  const cycle = cycleId
    ? await prisma.matchCycle.findFirst({ where: { id: cycleId, matchId: match.id } })
    : await prisma.matchCycle.findFirst({ where: { matchId: match.id }, orderBy: { cycleNumber: 'desc' } });
  if (!cycle) return { matchId: match.publicId, summaries: [] };
  const rows = await prisma.aIInningsSummary.findMany({ where: { cycleId: cycle.id }, orderBy: { innings: 'asc' } });
  return {
    matchId: match.publicId,
    cycleId: cycle.id,
    summaries: rows.map((r) => {
      const raw = r.highlights as any;
      const highlights: string[] = Array.isArray(raw) ? raw.map(String) : Array.isArray(raw?.highlights) ? raw.highlights.map(String) : [];
      const source: string = raw?.source ?? 'fallback';
      return { innings: r.innings, highlights, source, createdAt: r.createdAt.toISOString() };
    }),
  };
}
