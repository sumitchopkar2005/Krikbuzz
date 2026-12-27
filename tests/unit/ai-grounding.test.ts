import { afterEach, describe, expect, it, vi } from 'vitest';
import { validateSummaryHighlights, type SummaryFacts } from '../../apps/worker/src/summary-validation';

const facts: SummaryFacts = {
  team: 'Harbour City Hawks',
  totalRuns: 164,
  wickets: 5,
  overs: '20.0',
  runRate: '8.20',
  topBatter: 'Dev Desai 57 runs',
  topBatterName: 'Dev Desai',
  topBatterRuns: 57,
  topBowler: 'Zayan Inamdar 2/15',
  topBowlerName: 'Zayan Inamdar',
  topBowlerWickets: 2,
  topBowlerConceded: 15,
};

const validHighlights = [
  'Team Harbour City Hawks scored 164/5 in 20.0 overs at a run rate of 8.20.',
  'Dev Desai was the top scorer with 57 runs.',
  'Zayan Inamdar took 2/15 with the ball.',
];

describe('AI summary semantic grounding', () => {
  it('accepts three grounded highlights', () => {
    expect(validateSummaryHighlights(validHighlights, facts)).toBeNull();
  });

  it('rejects team boundary statistics attributed to a player', () => {
    const lines = [
      'Team Harbour City Hawks scored 164/5 in 20.0 overs at a run rate of 8.20.',
      'Dev Desai was the top scorer with 57 runs, supported by 13 fours and 7 sixes.',
      'Zayan Inamdar took 2/15 with the ball.',
    ];
    expect(validateSummaryHighlights(lines, facts)).toMatch(/team-only statistic/i);
  });

  it('rejects team runs attributed to the top batter', () => {
    const lines = [...validHighlights];
    lines[1] = 'Dev Desai scored 164 runs for Harbour City Hawks.';
    expect(validateSummaryHighlights(lines, facts)).toMatch(/top batter/i);
  });

  it('rejects batting numbers in the bowler sentence', () => {
    const lines = [...validHighlights];
    lines[2] = 'Zayan Inamdar scored 57 runs for the team.';
    expect(validateSummaryHighlights(lines, facts)).toMatch(/bowler sentence|batting figures/i);
  });

  it('rejects a score fraction that is not a supplied fact', () => {
    const lines = [...validHighlights];
    lines[0] = 'Team Harbour City Hawks scored 170/2 in 20.0 overs at a run rate of 8.20.';
    expect(validateSummaryHighlights(lines, facts)).toMatch(/not a supplied fact|not present/i);
  });

  it('rejects a run rate that differs from the fact', () => {
    const lines = [...validHighlights];
    lines[0] = 'Team Harbour City Hawks scored 164/5 in 20.0 overs at a run rate of 8.21.';
    expect(validateSummaryHighlights(lines, facts)).toMatch(/number not present|run rate/i);
  });

  it('rejects anything other than exactly three highlights', () => {
    expect(validateSummaryHighlights(validHighlights.slice(0, 2), facts)).toMatch(/exactly 3/i);
  });
});

describe('AI provider governance helpers', () => {
  const original = { ...process.env };
  afterEach(() => {
    process.env = { ...original };
    vi.resetModules();
  });

  it('parses retry delays from headers, Gemini details and messages', async () => {
    const { parseRetryDelaySeconds } = await import('../../apps/api/src/services/ai');
    expect(parseRetryDelaySeconds('45')).toBe(45);
    expect(parseRetryDelaySeconds('45s')).toBe(45);
    expect(parseRetryDelaySeconds('2m')).toBe(120);
    expect(Math.round(parseRetryDelaySeconds('11h24m52s') ?? 0)).toBe(11 * 3600 + 24 * 60 + 52);
    expect(parseRetryDelaySeconds(null)).toBeNull();
  });

  it('enforces a daily feature budget and keeps a priority reserve for commentary', async () => {
    vi.resetModules();
    process.env.AI_DAILY_TOTAL_BUDGET = '3';
    process.env.AI_DAILY_COMMENTARY_BUDGET = '2';
    process.env.AI_DAILY_SUMMARY_BUDGET = '0';
    process.env.AI_DAILY_ASK_BUDGET = '1';
    process.env.AI_DAILY_MODERATION_BUDGET = '0';
    const { reserveAIBudget } = await import('../../apps/api/src/services/ai');
    expect((await reserveAIBudget('commentary')).allowed).toBe(true);
    expect((await reserveAIBudget('commentary')).allowed).toBe(true);
    // Total is now 2; one call remains reserved for Ask/moderation/summary.
    expect((await reserveAIBudget('commentary')).allowed).toBe(false);
    expect((await reserveAIBudget('ask')).allowed).toBe(true);
    expect((await reserveAIBudget('ask')).allowed).toBe(false);
  });

  it('reports provider availability and budget usage', async () => {
    vi.resetModules();
    process.env.AI_API_KEY = '';
    process.env.GROQ_API_KEY = '';
    process.env.GEMINI_API_KEY = '';
    const { getAIStatus } = await import('../../apps/api/src/services/ai');
    const status = await getAIStatus();
    expect(status.configured).toBe(false);
    expect(status.available).toBe(false);
    expect(status.reason).toBe('not_configured');
    expect(status.budgets.limit).toBeGreaterThan(0);
    expect(status.budgets.byFeature.ask.limit).toBeGreaterThan(0);
  });
});
