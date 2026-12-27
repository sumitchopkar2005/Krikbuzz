/**
 * Semantic grounding checks for AI innings summaries.
 * Numbers are checked against the facts and against the entity they describe.
 */

export interface SummaryFacts {
  team: string;
  totalRuns: number;
  wickets: number;
  overs: string;
  runRate: string;
  topBatter?: string;
  topBatterName?: string;
  topBatterRuns?: number;
  topBowler?: string;
  topBowlerName?: string;
  topBowlerWickets?: number;
  topBowlerConceded?: number;
}

/**
 * Semantic grounding check for generated summaries. It checks numbers against
 * the facts AND against the entity/meaning they are attached to:
 * - team-only stats (fours, sixes, extras, boundaries) are not allowed;
 * - a sentence naming the top batter may only state that batter's runs;
 * - a sentence naming the bowler may only state the bowler's figures;
 * - score fractions and run rate must match the supplied facts exactly.
 */
export function validateSummaryHighlights(highlights: string[], facts: SummaryFacts): string | null {
  if (highlights.length !== 3) return 'expected exactly 3 highlights';
  if (highlights.some((line) => !line.trim())) return 'empty highlight';
  const forbidden = /\b(fours?|sixes|six|boundar(?:y|ies)|extras|wides?|no[- ]balls?)\b/i;
  const factText = `Team ${facts.team}. Score ${facts.totalRuns}/${facts.wickets} in ${facts.overs} overs. Run rate ${facts.runRate}. Top scorer ${facts.topBatter || 'none'}. Best bowler ${facts.topBowler || 'none'}.`;
  const allNumbers = new Set(factText.match(/\d+(?:\.\d+)?/g) || []);
  const teamFraction = `${facts.totalRuns}/${facts.wickets}`;
  const bowlerFraction =
    facts.topBowlerWickets !== undefined && facts.topBowlerConceded !== undefined
      ? `${facts.topBowlerWickets}/${facts.topBowlerConceded}`
      : null;
  for (const line of highlights) {
    if (forbidden.test(line)) return `team-only statistic mentioned: ${line}`;
    const numbers: string[] = line.match(/\d+(?:\.\d+)?/g) ?? [];
    if (numbers.some((n) => !allNumbers.has(n))) return `number not present in facts: ${line}`;
    for (const match of line.matchAll(/(\d+)\/(\d+)/g)) {
      const fraction = `${match[1]}/${match[2]}`;
      if (fraction !== teamFraction && fraction !== bowlerFraction) return `score fraction ${fraction} is not a supplied fact`;
    }
    if (/run rate/i.test(line)) {
      if (!numbers.includes(facts.runRate)) return 'run rate does not match fact';
      const rateMention = line.match(/run rate[^0-9]*(\d+(?:\.\d+)?)/i);
      if (rateMention && rateMention[1] !== facts.runRate) return 'run rate must equal supplied run rate';
    }
    if (facts.topBatterName && line.toLowerCase().includes(facts.topBatterName.toLowerCase())) {
      const allowed = new Set<string>([String(facts.topBatterRuns ?? '')]);
      if (numbers.some((n) => !allowed.has(n))) return 'top batter sentence has a number that is not the batter runs';
      if (/\b(wicket|bowl|figures|conceded)\b/i.test(line)) return 'batting sentence describes bowling figures';
    }
    if (facts.topBowlerName && line.toLowerCase().includes(facts.topBowlerName.toLowerCase())) {
      const allowed = new Set<string>([String(facts.topBowlerWickets ?? ''), String(facts.topBowlerConceded ?? '')]);
      if (numbers.some((n) => !allowed.has(n))) return 'bowler sentence has a number that is not the bowler figures';
      if (/\b(top scorer|batting|scored|runs? with)\b/i.test(line)) return 'bowling sentence describes batting figures';
    }
  }
  const choices = summaryChoices(facts);
  if (!highlights.every((line,i)=>choices[i]?.includes(line))) return 'unverified attribution or unsupported wording';
  return null;
}


export function summaryChoices(f: SummaryFacts): string[][] {
  return [
    [`Team ${f.team} scored ${f.totalRuns}/${f.wickets} in ${f.overs} overs at a run rate of ${f.runRate}.`,
     `${f.team} finished on ${f.totalRuns}/${f.wickets} in ${f.overs} overs.`],
    f.topBatterName ? [`${f.topBatterName} was the top scorer with ${f.topBatterRuns} runs.`,
     `${f.topBatterName} led the batting with ${f.topBatterRuns} runs.`] : ['No batting figures recorded.'],
    f.topBowlerName ? [`${f.topBowlerName} took ${f.topBowlerWickets}/${f.topBowlerConceded} with the ball.`,
     `${f.topBowlerName} returned figures of ${f.topBowlerWickets}/${f.topBowlerConceded}.`] : ['No bowling figures recorded.'],
  ];
}
