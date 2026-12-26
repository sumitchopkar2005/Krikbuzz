import type { BallEventType, DismissalType, ExtraType, PlayerRole } from '@krikbuzz/shared';

/** Static description of a player as needed by the rules engine. */
export interface EnginePlayer {
  id: string;
  name: string;
  role: PlayerRole;
  battingStyle?: string | null;
  bowlingStyle?: string | null;
}

export interface EngineTeam {
  id: string;
  name: string;
  shortName: string;
  /** Players are listed in batting order (index 0 opens). A T20 XI has 11 players. */
  players: EnginePlayer[];
}

export interface TossInfo {
  winnerTeamId: string;
  decision: 'BAT' | 'BOWL';
}

export interface FormatConfig {
  /** e.g. "T20" */
  name: string;
  oversPerInnings: number;
  maxOversPerBowler: number;
}

export interface DismissalWeights {
  bowled: number;
  caught: number;
  lbw: number;
  stumped: number;
  runOut: number;
}

/**
 * Event probabilities. Extras are rolled first as absolute per-delivery
 * probabilities. The remaining weights are conditional on a legal delivery off
 * the bat and are normalised after phase modifiers are applied.
 */
export interface ProbabilityConfig {
  wide: number;
  noBall: number;
  bye: number;
  legBye: number;
  wicket: number;
  dot: number;
  one: number;
  two: number;
  three: number;
  four: number;
  six: number;
  dismissal: DismissalWeights;
}

export interface MatchEngineConfig {
  matchId: string;
  cycleId: string;
  cycleNumber: number;
  teams: [EngineTeam, EngineTeam];
  format: FormatConfig;
  /** Seed for the deterministic PRNG. */
  seed: number;
  /** If omitted the toss is resolved from the seeded PRNG. */
  toss?: TossInfo;
  probabilities?: Partial<Omit<ProbabilityConfig, 'dismissal'>> & { dismissal?: Partial<DismissalWeights> };
  startedAt?: string;
}

export type BattingStatus = 'YET_TO_BAT' | 'NOT_OUT' | 'OUT';
export type InningsEndReason = 'ALL_OUT' | 'OVERS_COMPLETE' | 'TARGET_REACHED';

export interface BattingState {
  playerId: string;
  runs: number;
  balls: number;
  fours: number;
  sixes: number;
  status: BattingStatus;
  dismissalType: DismissalType | null;
  dismissedByBowlerId: string | null;
  fielderId: string | null;
  /** 1-based position in the batting order. */
  battingPosition: number;
}

export interface BowlingState {
  playerId: string;
  legalBalls: number;
  runsConceded: number;
  wickets: number;
  maidens: number;
  wides: number;
  noBalls: number;
  /** Runs charged to the bowler in the over currently being bowled (for maidens). */
  currentOverRuns: number;
  currentOverLegalBalls: number;
}

export interface PartnershipState {
  wicketNumber: number;
  batter1Id: string;
  batter2Id: string;
  runs: number;
  balls: number;
  unbroken: boolean;
  startScore: number;
}

export interface FallOfWicket {
  wicketNumber: number;
  runs: number;
  legalBalls: number;
  overs: string;
  batterId: string;
  batterRuns: number;
  dismissalType: DismissalType;
}

export interface InningsState {
  number: 1 | 2;
  battingTeamId: string;
  bowlingTeamId: string;
  target: number | null;
  status: 'IN_PROGRESS' | 'COMPLETED';
  endReason: InningsEndReason | null;
  totalRuns: number;
  wickets: number;
  /** Legal balls bowled in this innings. Overs are always derived from this. */
  legalBalls: number;
  extras: { wides: number; noBalls: number; byes: number; legByes: number };
  batting: Record<string, BattingState>;
  bowling: Record<string, BowlingState>;
  strikerId: string | null;
  nonStrikerId: string | null;
  bowlerId: string | null;
  nextBatterIndex: number;
  freeHit: boolean;
  partnerships: PartnershipState[];
  fallOfWickets: FallOfWicket[];
  lastOverBowlerId: string | null;
  startedAt: string;
  completedAt: string | null;
}

export type ResultType = 'WIN_BY_RUNS' | 'WIN_BY_WICKETS' | 'TIE';

export interface MatchResult {
  resultType: ResultType;
  winnerTeamId: string | null;
  marginRuns: number | null;
  marginWickets: number | null;
  ballsRemaining: number | null;
  summary: string;
}

export type EngineMatchStatus = 'LIVE' | 'INNINGS_BREAK' | 'COMPLETED';

export interface MatchState {
  matchId: string;
  cycleId: string;
  cycleNumber: number;
  format: FormatConfig;
  teams: [EngineTeam, EngineTeam];
  toss: TossInfo;
  status: EngineMatchStatus;
  /** 0-based index into `innings` for the innings currently in progress (or last played). */
  currentInningsIndex: number;
  innings: InningsState[];
  result: MatchResult | null;
  rngState: number;
  probabilities: ProbabilityConfig;
  startedAt: string;
  completedAt: string | null;
}

/** What the rules engine applied for one delivery. */
export interface EngineBall {
  inningsNumber: number;
  over: number;
  ballInOver: number;
  legalBall: boolean;
  batterId: string;
  nonStrikerId: string;
  bowlerId: string;
  batRuns: number;
  extraRuns: number;
  extraType: ExtraType | null;
  totalRuns: number;
  eventType: BallEventType;
  isWicket: boolean;
  dismissalType: DismissalType | null;
  dismissedPlayerId: string | null;
  fielderId: string | null;
  isFreeHit: boolean;
  scoreRuns: number;
  scoreWickets: number;
  scoreOvers: string;
  overCompleted: boolean;
  inningsCompleted: boolean;
  matchCompleted: boolean;
}

export type MatchEventType =
  | 'CYCLE_STARTED'
  | 'TOSS'
  | 'INNINGS_STARTED'
  | 'INNINGS_ENDED'
  | 'WICKET'
  | 'BOUNDARY_FOUR'
  | 'BOUNDARY_SIX'
  | 'MILESTONE'
  | 'MATCH_COMPLETED';

export interface EngineEvent {
  type: MatchEventType;
  title: string;
  description: string;
  inningsNumber: number | null;
  playerId: string | null;
  volume: number;
  data?: Record<string, unknown>;
}

/** The randomised outcome of a delivery before cricket rules are applied. */
export type DeliveryPlan =
  | { kind: 'WIDE'; runs: number }
  | { kind: 'NO_BALL'; batRuns: number }
  | { kind: 'BYE'; runs: number }
  | { kind: 'LEG_BYE'; runs: number }
  | { kind: 'RUNS'; batRuns: number }
  | { kind: 'WICKET'; dismissalType: Exclude<DismissalType, 'RUN_OUT'> }
  | { kind: 'RUN_OUT'; dismissedEnd: 'STRIKER' | 'NON_STRIKER' };

export interface StepResult {
  state: MatchState;
  ball: EngineBall;
  events: EngineEvent[];
  plan: DeliveryPlan;
}
