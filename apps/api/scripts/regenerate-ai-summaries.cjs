/* eslint-disable @typescript-eslint/no-require-imports */
/**
 * Maintenance script: identify stored AI innings summaries that contain team-only
 * statistics attributed to individuals (for example "fours" / "sixes") and replace
 * them with deterministic, verified fallback highlights derived from the database.
 *
 * Run inside the API image or with @prisma/client available:
 *   node apps/api/scripts/regenerate-ai-summaries.cjs
 */
const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient();
const SUSPICIOUS = /\b(fours?|sixes|six|boundar(?:y|ies)|extras)\b/i;

async function main() {
  const summaries = await prisma.aIInningsSummary.findMany({ orderBy: { createdAt: 'asc' } });
  let invalidated = 0;
  let checked = 0;
  for (const summary of summaries) {
    const payload = summary.highlights || {};
    if (payload.source !== 'ai') continue;
    checked += 1;
    const highlights = Array.isArray(payload.highlights) ? payload.highlights.map(String) : [];
    const bad = highlights.length !== 3 || highlights.some((line) => SUSPICIOUS.test(line));
    if (!bad) continue;
    const innings = await prisma.innings.findUnique({
      where: { cycleId_inningsNumber: { cycleId: summary.cycleId, inningsNumber: summary.innings } },
      include: { battingTeam: true },
    });
    if (!innings) continue;
    const [batters, bowlers] = await Promise.all([
      prisma.battingStatistics.findMany({ where: { inningsId: innings.id }, orderBy: { runs: 'desc' }, take: 1 }),
      prisma.bowlingStatistics.findMany({ where: { inningsId: innings.id }, orderBy: [{ wickets: 'desc' }, { runsConceded: 'asc' }], take: 1 }),
    ]);
    const [batter, bowler] = await Promise.all([
      batters[0] ? prisma.player.findUnique({ where: { id: batters[0].playerId }, select: { fullName: true } }) : null,
      bowlers[0] ? prisma.player.findUnique({ where: { id: bowlers[0].playerId }, select: { fullName: true } }) : null,
    ]);
    const overs = `${Math.floor(innings.legalBalls / 6)}.${innings.legalBalls % 6}`;
    const fallback = [
      `${innings.battingTeam.name} finished on ${innings.totalRuns}/${innings.wickets} in ${overs} overs.`,
      batters[0] ? `Top scorer: ${batter?.fullName || 'Batter'} ${batters[0].runs} runs.` : 'No individual batting highlight was recorded.',
      bowlers[0] ? `Leading bowler: ${bowler?.fullName || 'Bowler'} ${bowlers[0].wickets}/${bowlers[0].runsConceded}.` : 'No individual bowling highlight was recorded.',
    ];
    await prisma.aIInningsSummary.update({
      where: { id: summary.id },
      data: {
        highlights: {
          source: 'fallback',
          highlights: fallback,
          invalidated: {
            reason: 'stored AI summary attributed a team-only statistic to an individual player',
            previousHighlights: highlights,
            at: new Date().toISOString(),
          },
        },
      },
    });
    invalidated += 1;
    console.log(`Invalidated summary ${summary.id} (cycle ${summary.cycleId} innings ${summary.innings})`);
  }
  console.log(JSON.stringify({ checkedAiSummaries: checked, invalidated }));
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
