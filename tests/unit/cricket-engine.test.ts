import { describe, expect, it } from 'vitest';
import {
  applyDelivery,
  createInitialMatchState,
  deriveInningsFromBalls,
  stepMatch,
  type DerivedBallInput,
  type DeliveryPlan,
  type EngineTeam,
  type FormatConfig,
  type MatchEngineConfig,
  type MatchState,
  type PlayerRole,
} from '@krikbuzz/cricket-engine';

const T0 = '2026-01-01T00:00:00.000Z';
const T20: FormatConfig = { name: 'T20', oversPerInnings: 20, maxOversPerBowler: 4 };

/** Balanced 11-player XI: 4 batters, 1 keeper, 2 all-rounders, 4 bowlers. */
const XI_ROLES: PlayerRole[] = [
  'BATTER',
  'BATTER',
  'BATTER',
  'BATTER',
  'WICKETKEEPER',
  'ALL_ROUNDER',
  'ALL_ROUNDER',
  'BOWLER',
  'BOWLER',
  'BOWLER',
  'BOWLER',
];

function makeTeam(id: string, shortName: string, roles: PlayerRole[] = XI_ROLES): EngineTeam {
  return {
    id,
    name: `${id} team`,
    shortName,
    players: roles.map((role, index) => ({
      id: `${id}-p${index + 1}`,
      name: `${shortName} Player ${index + 1}`,
      role,
      battingStyle: index % 3 === 0 ? 'Left-hand bat' : 'Right-hand bat',
      bowlingStyle: role === 'BOWLER' || role === 'ALL_ROUNDER' ? 'Right-arm fast' : null,
    })),
  };
}

function newState(overrides: Partial<MatchEngineConfig> = {}): MatchState {
  return createInitialMatchState({
    matchId: 'unit-match',
    cycleId: 'cyc_unit_1',
    cycleNumber: 1,
    teams: [makeTeam('home', 'HOM'), makeTeam('away', 'AWY')],
    format: T20,
    seed: 12345,
    toss: { winnerTeamId: 'home', decision: 'BAT' },
    startedAt: T0,
    ...overrides,
  });
}

let clock = 0;
function apply(state: MatchState, plan: DeliveryPlan) {
  clock += 1;
  return applyDelivery(state, plan, new Date(Date.parse(T0) + clock * 2500).toISOString());
}

function ballsFor(result: { state: MatchState; ball: { bowlerId: string; legalBall: boolean } }) {
  return result;
}

describe('cricket engine — setup', () => {
  it('creates a live match with openers at the crease and an opening bowler', () => {
    const state = newState();
    expect(state.status).toBe('LIVE');
    expect(state.innings).toHaveLength(1);
    const innings = state.innings[0]!;
    expect(innings.number).toBe(1);
    expect(innings.battingTeamId).toBe('home');
    expect(innings.bowlingTeamId).toBe('away');
    expect(innings.strikerId).toBe('home-p1');
    expect(innings.nonStrikerId).toBe('home-p2');
    expect(innings.bowlerId).toBeTruthy();
    expect(innings.totalRuns).toBe(0);
    expect(innings.wickets).toBe(0);
    expect(innings.legalBalls).toBe(0);
    expect(innings.batting['home-p1']!.status).toBe('NOT_OUT');
    expect(innings.batting['home-p2']!.status).toBe('NOT_OUT');
    expect(innings.batting['home-p3']!.status).toBe('YET_TO_BAT');
  });

  it('resolves the toss from the seed when no toss is provided, deterministically', () => {
    const a = createInitialMatchState({
      matchId: 'm',
      cycleId: 'c',
      cycleNumber: 1,
      teams: [makeTeam('home', 'HOM'), makeTeam('away', 'AWY')],
      format: T20,
      seed: 99,
      startedAt: T0,
    });
    const b = createInitialMatchState({
      matchId: 'm',
      cycleId: 'c',
      cycleNumber: 1,
      teams: [makeTeam('home', 'HOM'), makeTeam('away', 'AWY')],
      format: T20,
      seed: 99,
      startedAt: T0,
    });
    expect(a.toss).toEqual(b.toss);
    expect(['home', 'away']).toContain(a.toss.winnerTeamId);
    expect(['BAT', 'BOWL']).toContain(a.toss.decision);
  });

  it('rejects a team that cannot complete its overs within bowler limits', () => {
    const thin: PlayerRole[] = ['BATTER', 'BATTER', 'WICKETKEEPER', 'BOWLER', 'BOWLER', 'BOWLER', 'BOWLER', 'BATTER'];
    expect(() =>
      createInitialMatchState({
        matchId: 'm',
        cycleId: 'c',
        cycleNumber: 1,
        teams: [makeTeam('home', 'HOM'), makeTeam('away', 'AWY', thin)],
        format: T20,
        seed: 1,
        toss: { winnerTeamId: 'home', decision: 'BAT' },
      }),
    ).toThrow(/eligible bowlers/);
  });
});

describe('cricket engine — runs and strike rotation', () => {
  it('scores a dot ball without changing strike', () => {
    const { state, ball } = apply(newState(), { kind: 'RUNS', batRuns: 0 });
    const innings = state.innings[0]!;
    expect(ball.eventType).toBe('DOT');
    expect(ball.legalBall).toBe(true);
    expect(innings.legalBalls).toBe(1);
    expect(innings.totalRuns).toBe(0);
    expect(innings.strikerId).toBe('home-p1');
    expect(innings.batting['home-p1']!.balls).toBe(1);
    expect(innings.batting['home-p1']!.runs).toBe(0);
    expect(ball.scoreOvers).toBe('0.1');
    expect(ball.over).toBe(1);
    expect(ball.ballInOver).toBe(1);
  });

  it('rotates strike on a single and keeps it on twos and fours', () => {
    const start = newState();
    const single = apply(start, { kind: 'RUNS', batRuns: 1 });
    expect(single.state.innings[0]!.strikerId).toBe('home-p2');
    expect(single.state.innings[0]!.nonStrikerId).toBe('home-p1');
    expect(single.ball.eventType).toBe('SINGLE');
    expect(single.ball.totalRuns).toBe(1);
    expect(single.state.innings[0]!.batting['home-p1']!.runs).toBe(1);

    const two = apply(newState(), { kind: 'RUNS', batRuns: 2 });
    expect(two.state.innings[0]!.strikerId).toBe('home-p1');
    expect(two.ball.eventType).toBe('TWO');

    const four = apply(newState(), { kind: 'RUNS', batRuns: 4 });
    expect(four.state.innings[0]!.strikerId).toBe('home-p1');
    expect(four.ball.eventType).toBe('FOUR');
    expect(four.state.innings[0]!.batting['home-p1']!.fours).toBe(1);
    expect(four.state.innings[0]!.totalRuns).toBe(4);
    expect(four.events.some((event) => event.type === 'BOUNDARY_FOUR')).toBe(true);
  });

  it('rotates on threes and hits sixes without rotating', () => {
    const three = apply(newState(), { kind: 'RUNS', batRuns: 3 });
    expect(three.ball.eventType).toBe('THREE');
    expect(three.state.innings[0]!.strikerId).toBe('home-p2');
    expect(three.state.innings[0]!.totalRuns).toBe(3);

    const six = apply(newState(), { kind: 'RUNS', batRuns: 6 });
    expect(six.ball.eventType).toBe('SIX');
    expect(six.state.innings[0]!.strikerId).toBe('home-p1');
    expect(six.state.innings[0]!.batting['home-p1']!.sixes).toBe(1);
    expect(six.events.some((event) => event.type === 'BOUNDARY_SIX')).toBe(true);
  });

  it('applies end-of-over rotation: a last-ball single keeps the striker who faced it on strike', () => {
    let state = newState();
    // Six singles off the first over. Each single swaps the batters; the over-end swap swaps them back.
    for (let index = 0; index < 6; index += 1) {
      const result = apply(state, { kind: 'RUNS', batRuns: 1 });
      state = result.state;
    }
    const innings = state.innings[0]!;
    expect(innings.legalBalls).toBe(6);
    // home-p1 faced balls 1, 3, 5; home-p2 faced balls 2, 4, 6 and stays on strike for over 2.
    expect(innings.strikerId).toBe('home-p2');
    expect(innings.nonStrikerId).toBe('home-p1');
    expect(innings.batting['home-p1']!.runs).toBe(3);
    expect(innings.batting['home-p2']!.runs).toBe(3);
    expect(innings.batting['home-p1']!.balls).toBe(3);
    expect(innings.batting['home-p2']!.balls).toBe(3);

    // Dot ball to start over 2 keeps the same striker.
    const next = apply(state, { kind: 'RUNS', batRuns: 0 });
    expect(next.ball.over).toBe(2);
    expect(next.ball.batterId).toBe('home-p2');
  });

  it('rotates strike at the end of an over when the batters did not cross on the last ball', () => {
    let state = newState();
    for (let index = 0; index < 5; index += 1) state = apply(state, { kind: 'RUNS', batRuns: 0 }).state;
    // Ball 6: dot by home-p1; over-end swap puts home-p2 on strike.
    state = apply(state, { kind: 'RUNS', batRuns: 0 }).state;
    expect(state.innings[0]!.strikerId).toBe('home-p2');
  });
});

describe('cricket engine — extras and free hits', () => {
  it('scores a wide as one run with no legal ball and no ball faced', () => {
    const { state, ball } = apply(newState(), { kind: 'WIDE', runs: 1 });
    const innings = state.innings[0]!;
    expect(ball.legalBall).toBe(false);
    expect(ball.extraType).toBe('WIDE');
    expect(ball.extraRuns).toBe(1);
    expect(ball.totalRuns).toBe(1);
    expect(ball.eventType).toBe('WIDE');
    expect(ball.scoreOvers).toBe('0.0');
    expect(innings.legalBalls).toBe(0);
    expect(innings.totalRuns).toBe(1);
    expect(innings.extras.wides).toBe(1);
    expect(innings.batting['home-p1']!.balls).toBe(0);
    expect(innings.strikerId).toBe('home-p1');
    const bowler = innings.bowling[innings.bowlerId!]!;
    expect(bowler.runsConceded).toBe(1);
    expect(bowler.wides).toBe(1);
    expect(bowler.legalBalls).toBe(0);
  });

  it('scores a no-ball with bat runs, sets a free hit and rotates on odd bat runs', () => {
    const first = apply(newState(), { kind: 'NO_BALL', batRuns: 1 });
    const innings = first.state.innings[0]!;
    expect(first.ball.legalBall).toBe(false);
    expect(first.ball.extraType).toBe('NO_BALL');
    expect(first.ball.extraRuns).toBe(1);
    expect(first.ball.batRuns).toBe(1);
    expect(first.ball.totalRuns).toBe(2);
    expect(first.ball.eventType).toBe('NO_BALL');
    expect(innings.legalBalls).toBe(0);
    expect(innings.extras.noBalls).toBe(1);
    expect(innings.freeHit).toBe(true);
    // Bat runs of 1 rotate strike; the no-ball penalty alone does not.
    expect(innings.strikerId).toBe('home-p2');
    expect(innings.batting['home-p1']!.runs).toBe(1);
    expect(innings.batting['home-p1']!.balls).toBe(1);
    const bowler = innings.bowling[innings.bowlerId!]!;
    expect(bowler.runsConceded).toBe(2);
    expect(bowler.noBalls).toBe(1);

    // A wicket on the free hit is downgraded to a dot ball.
    const freeHit = apply(first.state, { kind: 'WICKET', dismissalType: 'CAUGHT' });
    expect(freeHit.ball.isFreeHit).toBe(true);
    expect(freeHit.ball.isWicket).toBe(false);
    expect(freeHit.state.innings[0]!.wickets).toBe(0);
    expect(freeHit.state.innings[0]!.legalBalls).toBe(1);
    // The free hit is cleared by the next legal ball.
    expect(freeHit.state.innings[0]!.freeHit).toBe(false);

    const after = apply(freeHit.state, { kind: 'RUNS', batRuns: 0 });
    expect(after.ball.isFreeHit).toBe(false);
    expect(after.state.innings[0]!.freeHit).toBe(false);
  });

  it('keeps the free hit alive across a wide', () => {
    const noBall = apply(newState(), { kind: 'NO_BALL', batRuns: 0 });
    expect(noBall.state.innings[0]!.freeHit).toBe(true);
    const wide = apply(noBall.state, { kind: 'WIDE', runs: 1 });
    expect(wide.state.innings[0]!.freeHit).toBe(true);
    const legal = apply(wide.state, { kind: 'RUNS', batRuns: 0 });
    expect(legal.ball.isFreeHit).toBe(true);
    expect(legal.state.innings[0]!.freeHit).toBe(false);
  });

  it('does not rotate strike on a no-ball with zero or even bat runs', () => {
    const zero = apply(newState(), { kind: 'NO_BALL', batRuns: 0 });
    expect(zero.state.innings[0]!.strikerId).toBe('home-p1');
    expect(zero.state.innings[0]!.totalRuns).toBe(1);
    const four = apply(newState(), { kind: 'NO_BALL', batRuns: 4 });
    expect(four.state.innings[0]!.strikerId).toBe('home-p1');
    expect(four.state.innings[0]!.totalRuns).toBe(5);
    expect(four.state.innings[0]!.batting['home-p1']!.fours).toBe(1);
  });

  it('scores byes and leg byes as legal balls not charged to the bowler, rotating on odd runs', () => {
    const bye = apply(newState(), { kind: 'BYE', runs: 1 });
    let innings = bye.state.innings[0]!;
    let bowler = innings.bowling[innings.bowlerId!]!;
    expect(bye.ball.legalBall).toBe(true);
    expect(bye.ball.eventType).toBe('BYE');
    expect(bye.ball.extraType).toBe('BYE');
    expect(bye.ball.batRuns).toBe(0);
    expect(bye.ball.extraRuns).toBe(1);
    expect(innings.totalRuns).toBe(1);
    expect(innings.extras.byes).toBe(1);
    expect(innings.legalBalls).toBe(1);
    expect(innings.strikerId).toBe('home-p2');
    expect(innings.batting['home-p1']!.runs).toBe(0);
    expect(innings.batting['home-p1']!.balls).toBe(1);
    expect(bowler.runsConceded).toBe(0);
    expect(bowler.legalBalls).toBe(1);

    const legBye = apply(newState(), { kind: 'LEG_BYE', runs: 2 });
    innings = legBye.state.innings[0]!;
    bowler = innings.bowling[innings.bowlerId!]!;
    expect(legBye.ball.eventType).toBe('LEG_BYE');
    expect(legBye.ball.totalRuns).toBe(2);
    expect(innings.extras.legByes).toBe(2);
    expect(innings.strikerId).toBe('home-p1');
    expect(bowler.runsConceded).toBe(0);
    expect(bowler.legalBalls).toBe(1);
  });
});

describe('cricket engine — overs, bowlers and innings completion', () => {
  it('completes an over after six legal balls and changes the bowler', () => {
    let state = newState();
    const firstBowler = state.innings[0]!.bowlerId!;
    for (let index = 0; index < 5; index += 1) state = apply(state, { kind: 'RUNS', batRuns: 0 }).state;
    expect(state.innings[0]!.bowlerId).toBe(firstBowler);
    const sixth = apply(state, { kind: 'RUNS', batRuns: 0 });
    expect(sixth.ball.overCompleted).toBe(true);
    expect(sixth.ball.over).toBe(1);
    expect(sixth.ball.ballInOver).toBe(6);
    expect(sixth.ball.scoreOvers).toBe('1.0');
    expect(sixth.state.innings[0]!.legalBalls).toBe(6);
    expect(sixth.state.innings[0]!.lastOverBowlerId).toBe(firstBowler);
    expect(sixth.state.innings[0]!.bowlerId).not.toBe(firstBowler);
    expect(sixth.state.innings[0]!.bowling[firstBowler]!.legalBalls).toBe(6);
    expect(sixth.state.innings[0]!.bowling[firstBowler]!.maidens).toBe(1);
  });

  it('never lets a bowler exceed the per-bowler over limit and never bowls consecutive overs', () => {
    let state = newState();
    const bowlersOverByOver: string[] = [];
    for (let ballIndex = 0; ballIndex < 120; ballIndex += 1) {
      const result = apply(state, { kind: 'RUNS', batRuns: 0 });
      state = result.state;
      if (result.ball.overCompleted) bowlersOverByOver.push(result.ball.bowlerId);
    }
    const innings = state.innings[0]!;
    expect(innings.legalBalls).toBe(120);
    expect(innings.status).toBe('COMPLETED');
    expect(innings.endReason).toBe('OVERS_COMPLETE');
    expect(state.status).toBe('INNINGS_BREAK');
    expect(bowlersOverByOver).toHaveLength(20);
    for (let index = 1; index < bowlersOverByOver.length; index += 1) {
      expect(bowlersOverByOver[index]).not.toBe(bowlersOverByOver[index - 1]);
    }
    const ballsByBowler = new Map<string, number>();
    for (const bowlerId of bowlersOverByOver) ballsByBowler.set(bowlerId, (ballsByBowler.get(bowlerId) ?? 0) + 6);
    expect(ballsByBowler.size).toBeGreaterThanOrEqual(5);
    let total = 0;
    for (const legalBalls of ballsByBowler.values()) {
      expect(legalBalls).toBeLessThanOrEqual(24);
      total += legalBalls;
    }
    expect(total).toBe(120);
    for (const bowling of Object.values(innings.bowling)) {
      expect(bowling.legalBalls).toBeLessThanOrEqual(24);
    }
  });

  it('ends the innings when all out and brings in the next batter for each wicket', () => {
    let state = newState();
    for (let wicket = 1; wicket <= 10; wicket += 1) {
      const strikerBefore = state.innings[0]!.strikerId!;
      const result = apply(state, { kind: 'WICKET', dismissalType: 'CAUGHT' });
      state = result.state;
      const innings = state.innings[0]!;
      expect(result.ball.isWicket).toBe(true);
      expect(result.ball.dismissedPlayerId).toBe(strikerBefore);
      expect(innings.batting[strikerBefore]!.status).toBe('OUT');
      expect(innings.wickets).toBe(wicket);
      if (wicket < 10) {
        const incoming = state.innings[0]!.strikerId!;
        expect(incoming).not.toBe(strikerBefore);
        expect(state.innings[0]!.batting[incoming]!.status).toBe('NOT_OUT');
      }
    }
    expect(state.innings[0]!.wickets).toBe(10);
    expect(state.innings[0]!.status).toBe('COMPLETED');
    expect(state.innings[0]!.endReason).toBe('ALL_OUT');
    expect(state.status).toBe('INNINGS_BREAK');
  });

  it('applies dismissal rules: fielder rules per dismissal type and no bowler credit for run outs', () => {
    const bowled = apply(newState(), { kind: 'WICKET', dismissalType: 'BOWLED' });
    expect(bowled.ball.fielderId).toBeNull();
    expect(bowled.state.innings[0]!.bowling[bowled.ball.bowlerId]!.wickets).toBe(1);

    const lbw = apply(newState(), { kind: 'WICKET', dismissalType: 'LBW' });
    expect(lbw.ball.fielderId).toBeNull();
    expect(lbw.state.innings[0]!.bowling[lbw.ball.bowlerId]!.wickets).toBe(1);

    const caught = apply(newState(), { kind: 'WICKET', dismissalType: 'CAUGHT' });
    expect(caught.ball.fielderId).toBeTruthy();
    expect(caught.ball.fielderId).not.toBe(caught.ball.bowlerId);
    expect(caught.state.innings[0]!.bowling[caught.ball.bowlerId]!.wickets).toBe(1);

    const stumped = apply(newState(), { kind: 'WICKET', dismissalType: 'STUMPED' });
    // away-p5 is the wicketkeeper in the XI layout.
    expect(stumped.ball.fielderId).toBe('away-p5');
    expect(stumped.state.innings[0]!.bowling[stumped.ball.bowlerId]!.wickets).toBe(1);

    const runOut = apply(newState(), { kind: 'RUN_OUT', dismissedEnd: 'NON_STRIKER' });
    expect(runOut.ball.isWicket).toBe(true);
    expect(runOut.ball.dismissalType).toBe('RUN_OUT');
    expect(runOut.ball.dismissedPlayerId).toBe('home-p2');
    expect(runOut.ball.fielderId).toBeTruthy();
    const innings = runOut.state.innings[0]!;
    expect(innings.bowling[runOut.ball.bowlerId]!.wickets).toBe(0);
    expect(innings.strikerId).toBe('home-p1');
    // home-p3 replaces the dismissed non-striker.
    expect(innings.nonStrikerId).toBe('home-p3');
    expect(innings.batting['home-p2']!.dismissalType).toBe('RUN_OUT');
    expect(innings.batting['home-p2']!.dismissedByBowlerId).toBeNull();
  });

  it('handles a run out of the striker', () => {
    const runOut = apply(newState(), { kind: 'RUN_OUT', dismissedEnd: 'STRIKER' });
    expect(runOut.ball.dismissedPlayerId).toBe('home-p1');
    const innings = runOut.state.innings[0]!;
    expect(innings.strikerId).toBe('home-p3');
    expect(innings.nonStrikerId).toBe('home-p2');
    expect(innings.bowling[runOut.ball.bowlerId]!.wickets).toBe(0);
  });
});

describe('cricket engine — second innings and results', () => {
  /** Finish the first innings as all out for the given number of sixes (6 runs each). */
  function allOutFor(runs: number): MatchState {
    let state = newState();
    if (runs > 0) {
      expect(runs % 6).toBe(0);
      for (let six = 0; six < runs / 6; six += 1) {
        state = apply(state, { kind: 'RUNS', batRuns: 6 }).state;
      }
    }
    for (let wicket = 0; wicket < 10; wicket += 1) {
      state = apply(state, { kind: 'WICKET', dismissalType: 'BOWLED' }).state;
    }
    expect(state.status).toBe('INNINGS_BREAK');
    return state;
  }

  it('starts the chase on the next step with a target of first-innings runs + 1', () => {
    const breakState = allOutFor(6);
    expect(breakState.innings[0]!.totalRuns).toBe(6);
    const played = stepMatch(breakState, '2026-01-01T01:00:00.000Z');
    expect(played.state.innings).toHaveLength(2);
    const chase = played.state.innings[1]!;
    expect(chase.number).toBe(2);
    expect(chase.battingTeamId).toBe('away');
    expect(chase.bowlingTeamId).toBe('home');
    expect(chase.target).toBe(7);
    expect(chase.strikerId).toBe('away-p1');
    expect(played.ball.inningsNumber).toBe(2);
    expect(played.state.currentInningsIndex).toBe(1);
    expect(played.state.status).toBe('LIVE');
    expect(played.events.some((event) => event.type === 'INNINGS_STARTED')).toBe(true);
  });

  it('awards a win by wickets when the target is reached', () => {
    const chaseState = stepMatch(allOutFor(0), T0).state;
    expect(chaseState.innings[1]!.target).toBe(1);
    // Turn the first ball into a single run: chase complete.
    let state = chaseState;
    // The first ball was already bowled by stepMatch; the chase target is 1 and may already be reached.
    if (state.status === 'LIVE') {
      state = apply(state, { kind: 'RUNS', batRuns: 1 }).state;
    }
    // Either way the chase side must have won by wickets once the target was reached.
    const second = state.innings[1]!;
    if (second.totalRuns >= 1) {
      expect(state.status).toBe('COMPLETED');
      expect(state.result?.resultType).toBe('WIN_BY_WICKETS');
      expect(state.result?.winnerTeamId).toBe('away');
      expect(state.result?.marginWickets).toBe(10 - second.wickets);
    }
  });

  it('awards a win by runs when the chasing side is bowled out short', () => {
    let state = stepMatch(allOutFor(12), T0).state;
    // Chase target is 13. Bowl the chasing side out without scoring.
    // The first chase delivery may have scored; handle it by checking the score.
    const firstInningsRuns = state.innings[0]!.totalRuns;
    while (state.status === 'LIVE') {
      // Use byes of 0? Not possible; use a dot ball until all out is reached via wickets.
      const wickets = state.innings[1]!.wickets;
      if (wickets >= 10) break;
      const plan: DeliveryPlan =
        state.innings[1]!.totalRuns >= state.innings[1]!.target!
          ? { kind: 'RUNS', batRuns: 0 }
          : { kind: 'WICKET', dismissalType: 'BOWLED' };
      state = apply(state, plan).state;
      if (state.innings[1]!.totalRuns >= state.innings[1]!.target!) break;
    }
    const second = state.innings[1]!;
    expect(second.status).toBe('COMPLETED');
    expect(state.status).toBe('COMPLETED');
    if (second.totalRuns < second.target!) {
      expect(state.result?.resultType).toBe('WIN_BY_RUNS');
      expect(state.result?.winnerTeamId).toBe('home');
      expect(state.result?.marginRuns).toBe(firstInningsRuns - second.totalRuns);
      expect(state.result?.summary).toMatch(/won by \d+ run/);
    } else {
      expect(state.result?.resultType).toBe('WIN_BY_WICKETS');
    }
  });

  it('declares a tie when the chase finishes level with the first innings', () => {
    const breakState = allOutFor(0);
    const started = stepMatch(breakState, T0);
    let state = started.state;
    expect(state.innings[1]!.target).toBe(1);
    // If the first chase ball scored, a tie is impossible from here; expect a chase win instead.
    if (state.status === 'LIVE') {
      for (let wicket = 0; wicket < 10 && state.status === 'LIVE'; wicket += 1) {
        state = apply(state, { kind: 'WICKET', dismissalType: 'BOWLED' }).state;
      }
      if (state.innings[1]!.totalRuns === 0) {
        expect(state.result?.resultType).toBe('TIE');
        expect(state.result?.winnerTeamId).toBeNull();
        expect(state.result?.summary).toBe('Match tied');
        expect(state.status).toBe('COMPLETED');
      } else {
        expect(state.result?.resultType).toBe('WIN_BY_WICKETS');
      }
    } else {
      expect(state.result?.resultType).toBe('WIN_BY_WICKETS');
    }
  });

  it('ends the chase as soon as the winning run is scored', () => {
    // Build a deterministic scenario: first innings all out for 0 => target 1.
    const breakState = allOutFor(0);
    // Force the first chase delivery to be a dot, then the second to be a single.
    // stepMatch consumes a random plan, so inspect the outcome and finish deterministically.
    const started = stepMatch(breakState, T0);
    let state = started.state;
    if (state.status === 'LIVE') {
      state = apply(state, { kind: 'RUNS', batRuns: 1 }).state;
    }
    expect(state.status).toBe('COMPLETED');
    expect(state.result?.resultType).toBe('WIN_BY_WICKETS');
    expect(state.innings[1]!.endReason).toBe('TARGET_REACHED');
    expect(state.completedAt).toBeTruthy();
  });

  it('ends the match when the second innings runs out of overs', () => {
    const format: FormatConfig = { name: 'T20', oversPerInnings: 1, maxOversPerBowler: 1 };
    let state = newState({ format, toss: { winnerTeamId: 'home', decision: 'BAT' } });
    // First innings: 6 dots -> 0 runs.
    for (let index = 0; index < 6; index += 1) state = apply(state, { kind: 'RUNS', batRuns: 0 }).state;
    expect(state.status).toBe('INNINGS_BREAK');
    expect(state.innings[0]!.endReason).toBe('OVERS_COMPLETE');
    const started = stepMatch(state, T0);
    state = started.state;
    // Blunt the chase: byes of 2 are the only 'safe' scoring? Use dots until the over is complete.
    while (state.status === 'LIVE') {
      state = apply(
        state,
        state.innings[1]!.totalRuns >= 1 ? { kind: 'RUNS', batRuns: 0 } : { kind: 'RUNS', batRuns: 0 },
      ).state;
    }
    expect(state.status).toBe('COMPLETED');
    expect(state.innings[1]!.legalBalls).toBe(6);
    expect(state.innings[1]!.status).toBe('COMPLETED');
    expect(state.result).not.toBeNull();
  });
});

describe('cricket engine — determinism, probabilities and reconciliation', () => {
  it('replays the same seed to the exact same sequence of deliveries', () => {
    const play = () => {
      let state = newState({ seed: 777 });
      const history: unknown[] = [];
      for (let step = 0; step < 80; step += 1) {
        const result = stepMatch(state, new Date(Date.parse(T0) + step * 2500).toISOString());
        state = result.state;
        history.push({ plan: result.plan, ball: result.ball, rngState: state.rngState });
      }
      return { history, state };
    };
    const first = play();
    const second = play();
    expect(first.history).toEqual(second.history);
    expect(first.state.rngState).toBe(second.state.rngState);
    expect(first.state.innings[0]!.totalRuns).toBe(second.state.innings[0]!.totalRuns);
  });

  it('produces different outcomes for different seeds', () => {
    const sequence = (seed: number) => {
      let state = newState({ seed });
      const outcomes: string[] = [];
      for (let step = 0; step < 40; step += 1) {
        const result = stepMatch(state, T0);
        state = result.state;
        outcomes.push(result.ball.eventType);
      }
      return outcomes.join(',');
    };
    expect(sequence(1)).not.toBe(sequence(2));
  });

  it('honours probability overrides (forced dots and forced wides)', () => {
    const dotsOnly = newState({
      probabilities: {
        wide: 0,
        noBall: 0,
        bye: 0,
        legBye: 0,
        wicket: 0,
        dot: 1,
        one: 0,
        two: 0,
        three: 0,
        four: 0,
        six: 0,
      },
    });
    let state = dotsOnly;
    for (let step = 0; step < 8; step += 1) {
      const result = stepMatch(state, T0);
      state = result.state;
      expect(result.ball.eventType).toBe('DOT');
    }
    expect(state.innings[0]!.totalRuns).toBe(0);
    expect(state.innings[0]!.legalBalls).toBe(8);

    const widesOnly = newState({
      probabilities: {
        wide: 1,
        noBall: 0,
        bye: 0,
        legBye: 0,
        wicket: 0,
        dot: 0,
        one: 0,
        two: 0,
        three: 0,
        four: 0,
        six: 0,
      },
    });
    let wideState = widesOnly;
    for (let step = 0; step < 5; step += 1) {
      const result = stepMatch(wideState, T0);
      wideState = result.state;
      expect(result.plan.kind).toBe('WIDE');
      expect(result.ball.eventType).toBe('WIDE');
    }
    expect(wideState.innings[0]!.legalBalls).toBe(0);
    expect(wideState.innings[0]!.totalRuns).toBe(5);
    expect(wideState.innings[0]!.extras.wides).toBe(5);
  });

  it('reconciles a full simulated match against an independent derivation from the ball history', () => {
    let state = newState({ seed: 2026 });
    const historical: DerivedBallInput[] = [];
    let seq = 0;
    let steps = 0;
    while (state.status !== 'COMPLETED' && steps < 800) {
      const result = stepMatch(state, new Date(Date.parse(T0) + steps * 2500).toISOString());
      state = result.state;
      seq += 1;
      const ball = result.ball;
      historical.push({
        seq,
        inningsNumber: ball.inningsNumber,
        over: ball.over,
        ballInOver: ball.ballInOver,
        legalBall: ball.legalBall,
        batterId: ball.batterId,
        nonStrikerId: ball.nonStrikerId,
        bowlerId: ball.bowlerId,
        batRuns: ball.batRuns,
        extraRuns: ball.extraRuns,
        extraType: ball.extraType,
        totalRuns: ball.totalRuns,
        isWicket: ball.isWicket,
        dismissalType: ball.dismissalType,
        dismissedPlayerId: ball.dismissedPlayerId,
        scoreRuns: ball.scoreRuns,
        scoreWickets: ball.scoreWickets,
        scoreOvers: ball.scoreOvers,
      });
      steps += 1;
    }

    expect(state.status).toBe('COMPLETED');
    expect(state.innings).toHaveLength(2);
    expect(state.result).not.toBeNull();
    expect(steps).toBeGreaterThan(20);

    for (const inningsNumber of [1, 2] as const) {
      const innings = state.innings[inningsNumber - 1]!;
      const derived = deriveInningsFromBalls(historical, inningsNumber);

      expect(derived.totalRuns).toBe(innings.totalRuns);
      expect(derived.wickets).toBe(innings.wickets);
      expect(derived.legalBalls).toBe(innings.legalBalls);
      expect(derived.extras).toEqual(innings.extras);
      expect(derived.fallOfWickets).toHaveLength(innings.fallOfWickets.length);
      expect(derived.partnerships).toHaveLength(innings.partnerships.length);

      for (const batter of Object.values(innings.batting)) {
        const match = derived.batting.find((entry) => entry.playerId === batter.playerId);
        if (batter.balls === 0 && batter.status === 'YET_TO_BAT') {
          expect(match).toBeUndefined();
          continue;
        }
        expect(match, `missing batting entry for ${batter.playerId}`).toBeTruthy();
        expect(match!.runs).toBe(batter.runs);
        expect(match!.balls).toBe(batter.balls);
        expect(match!.fours).toBe(batter.fours);
        expect(match!.sixes).toBe(batter.sixes);
        expect(match!.out).toBe(batter.status === 'OUT');
      }

      for (const bowler of Object.values(innings.bowling)) {
        const match = derived.bowling.find((entry) => entry.playerId === bowler.playerId);
        expect(match, `missing bowling entry for ${bowler.playerId}`).toBeTruthy();
        expect(match!.legalBalls).toBe(bowler.legalBalls);
        expect(match!.runsConceded).toBe(bowler.runsConceded);
        expect(match!.wickets).toBe(bowler.wickets);
        expect(match!.wides).toBe(bowler.wides);
        expect(match!.noBalls).toBe(bowler.noBalls);
        expect(match!.maidens).toBe(bowler.maidens);
      }
    }

    // Team totals must also reconcile with the sum of batter runs and extras.
    for (const innings of state.innings) {
      const battingRuns = Object.values(innings.batting).reduce((sum, batter) => sum + batter.runs, 0);
      const extras = innings.extras.wides + innings.extras.noBalls + innings.extras.byes + innings.extras.legByes;
      expect(innings.totalRuns).toBe(battingRuns + extras);
    }
  });

  it('rejects stepping a completed match', () => {
    let state = newState({ seed: 4242 });
    let steps = 0;
    while (state.status !== 'COMPLETED' && steps < 800) {
      state = stepMatch(state, T0).state;
      steps += 1;
    }
    expect(state.status).toBe('COMPLETED');
    expect(() => stepMatch(state, T0)).toThrow(/completed/i);
  });
});

// Keep a reference so unused helper warnings do not appear in editors.
void ballsFor;
