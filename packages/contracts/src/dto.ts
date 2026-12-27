import type { BallEventType, DismissalType, ExtraType, MatchStatusValue, PlayerRole } from '@krikbuzz/shared';

/** Auth -------------------------------------------------------------------- */

export interface AuthUserDto {
  id: string;
  email: string;
  name: string;
  role: 'fan' | 'admin';
  createdAt?: string;
}

export interface PreferencesDto {
  theme: 'light' | 'dark' | 'system';
  notificationsEnabled: boolean;
  liveRefreshEnabled: boolean;
  favouriteTeamId: string | null;
}

export interface AuthResponseDto {
  token: string;
  refreshToken: string;
  expiresIn: number;
  user: AuthUserDto;
}

export interface MeResponseDto {
  user: AuthUserDto & { preferences: PreferencesDto };
}

/** Teams and players ------------------------------------------------------- */

export interface TeamDto {
  id: string;
  slug: string;
  name: string;
  shortName: string;
  primaryColor: string;
  secondaryColor: string;
  logo: string;
  description: string;
  homeVenue: string | null;
  isSynthetic: boolean;
  playerCount?: number;
}

export interface PlayerDto {
  id: string;
  teamId: string;
  team?: Pick<TeamDto, 'id' | 'name' | 'shortName' | 'primaryColor' | 'secondaryColor' | 'logo'>;
  fullName: string;
  role: PlayerRole;
  battingStyle: string;
  bowlingStyle: string | null;
  jerseyNumber: number;
  imageUrl: string | null;
}

export interface TeamListItemDto extends TeamDto {
  playerCount: number;
  captainName: string | null;
  matchesPlayed: number;
  wins: number;
}

export interface TeamDetailDto extends TeamListItemDto {
  players: PlayerDto[];
  recentMatches: MatchListItemDto[];
}

export interface PlayerCareerStatsDto {
  matches: number;
  inningsBatted: number;
  runs: number;
  ballsFaced: number;
  strikeRate: number;
  fours: number;
  sixes: number;
  highestScore: number;
  notOuts: number;
  fifties: number;
  hundreds: number;
  battingAverage: number | null;
  inningsBowled: number;
  legalBallsBowled: number;
  oversBowled: string;
  runsConceded: number;
  wickets: number;
  economy: number;
  bestBowlingWickets: number | null;
  bestBowlingRuns: number | null;
  maidens: number;
  wides: number;
  noBalls: number;
}

export interface PlayerPerformanceDto {
  matchId: string;
  matchTitle: string;
  cycleId: string;
  inningsNumber: number;
  runs: number;
  balls: number;
  fours: number;
  sixes: number;
  strikeRate: number;
  status: string;
  didBowl: boolean;
  wickets: number;
  runsConceded: number;
  legalBallsBowled: number;
  economy: number;
  startedAt: string;
}

export interface PlayerDetailDto extends PlayerDto {
  isSynthetic: boolean;
  career: PlayerCareerStatsDto;
  recentPerformances: PlayerPerformanceDto[];
  teamRosterCount?: number;
}

/** Matches ----------------------------------------------------------------- */

export interface InningsSummaryDto {
  number: number;
  battingTeamId: string;
  bowlingTeamId: string;
  status: string;
  totalRuns: number;
  wickets: number;
  legalBalls: number;
  overs: string;
  runRate: number;
  target: number | null;
}

export interface MatchListItemDto {
  id: string;
  title: string;
  format: string;
  oversPerInnings: number;
  venue: string;
  status: MatchStatusValue;
  scheduledStart: string;
  isSimulated: boolean;
  isFeatured: boolean;
  homeTeam: TeamDto;
  awayTeam: TeamDto;
  currentCycle: { id: string; cycleNumber: number; status: string } | null;
  currentInningsNumber: number | null;
  target: number | null;
  resultSummary: string | null;
  winnerTeamId: string | null;
  innings: InningsSummaryDto[];
  live: {
    battingTeamId: string;
    bowlingTeamId: string;
    score: { runs: number; wickets: number; overs: string };
    lastSeq: number;
    lastBallAt: string | null;
  } | null;
}

export interface BallDto {
  id: string;
  matchId: string;
  cycleId: string;
  seq: number;
  innings: number;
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
  isFreeHit: boolean;
  score: { runs: number; wickets: number; overs: string };
  timestamp: string;
}

export interface BatterLiveDto {
  playerId: string;
  name: string;
  runs: number;
  balls: number;
  fours: number;
  sixes: number;
  strikeRate: number;
  isStriker: boolean;
}

export interface BowlerLiveDto {
  playerId: string;
  name: string;
  legalBalls: number;
  overs: string;
  maidens: number;
  runsConceded: number;
  wickets: number;
  economy: number;
  wides: number;
  noBalls: number;
}

export interface PartnershipDto {
  wicketNumber: number;
  batter1Id: string;
  batter1Name: string;
  batter2Id: string;
  batter2Name: string;
  runs: number;
  balls: number;
  unbroken: boolean;
  startScore: number;
}

export interface FallOfWicketDto {
  wicketNumber: number;
  runs: number;
  legalBalls: number;
  overs: string;
  batterId: string;
  batterName: string;
  batterRuns: number;
  dismissalType: DismissalType;
}

export interface MatchEventDto {
  id: string;
  type: string;
  title: string;
  description: string;
  inningsNumber: number | null;
  volume?: number;
  seq: number | null;
  createdAt: string;
}

export interface LiveSnapshotDto {
  cycleId: string;
  cycleNumber: number;
  status: MatchStatusValue;
  inningsNumber: number;
  battingTeamId: string;
  bowlingTeamId: string;
  score: { runs: number; wickets: number; overs: string; legalBalls: number };
  runRate: number;
  requiredRunRate: number | null;
  runsRemaining: number | null;
  ballsRemaining: number | null;
  target: number | null;
  freeHit: boolean;
  striker: BatterLiveDto | null;
  nonStriker: BatterLiveDto | null;
  bowler: BowlerLiveDto | null;
  partnership: PartnershipDto | null;
  recentBalls: BallDto[];
  fallOfWickets: FallOfWicketDto[];
  events: MatchEventDto[];
  lastSeq: number;
  lastUpdatedAt: string | null;
}

export interface MatchDetailDto {
  id: string;
  title: string;
  format: string;
  oversPerInnings: number;
  maxOversPerBowler: number;
  venue: string;
  status: MatchStatusValue;
  scheduledStart: string;
  isSimulated: boolean;
  isFeatured: boolean;
  homeTeam: TeamDto;
  awayTeam: TeamDto;
  toss: { winnerTeamId: string; winnerTeamName: string; decision: 'BAT' | 'BOWL'; text: string } | null;
  currentCycle: {
    id: string;
    cycleNumber: number;
    status: string;
    startedAt: string;
    completedAt: string | null;
  } | null;
  currentInningsNumber: number | null;
  target: number | null;
  result: { resultType: string; winnerTeamId: string | null; summary: string } | null;
  innings: InningsSummaryDto[];
  live: LiveSnapshotDto | null;
  squads: { home: PlayerDto[]; away: PlayerDto[] };
  lastSeq: number;
  lastUpdatedAt: string | null;
}

export interface MatchCycleDto {
  id: string;
  cycleNumber: number;
  status: string;
  toss: string | null;
  startedAt: string;
  completedAt: string | null;
  resultSummary: string | null;
  winnerTeamId: string | null;
  firstSeq: number;
  lastSeq: number;
  innings: InningsSummaryDto[];
}

/** Scorecard --------------------------------------------------------------- */

export interface ScorecardBatterDto {
  playerId: string;
  name: string;
  role: PlayerRole;
  battingPosition: number;
  runs: number;
  balls: number;
  fours: number;
  sixes: number;
  strikeRate: number;
  status: 'YET_TO_BAT' | 'NOT_OUT' | 'OUT';
  isStriker: boolean;
  isNonStriker: boolean;
  dismissal: { type: DismissalType; text: string; bowlerId: string | null; bowlerName: string | null } | null;
}

export interface ScorecardBowlerDto {
  playerId: string;
  name: string;
  legalBalls: number;
  overs: string;
  maidens: number;
  runsConceded: number;
  wickets: number;
  economy: number;
  wides: number;
  noBalls: number;
  isBowling: boolean;
}

export interface ScorecardInningsDto {
  number: number;
  battingTeam: TeamDto;
  bowlingTeam: TeamDto;
  status: string;
  endReason: string | null;
  totalRuns: number;
  wickets: number;
  legalBalls: number;
  overs: string;
  runRate: number;
  target: number | null;
  extras: { wides: number; noBalls: number; byes: number; legByes: number; total: number };
  batting: ScorecardBatterDto[];
  yetToBat: Array<{ playerId: string; name: string; role: PlayerRole }>;
  bowling: ScorecardBowlerDto[];
  fallOfWickets: FallOfWicketDto[];
  partnerships: PartnershipDto[];
  currentPartnership: PartnershipDto | null;
  topBatters: ScorecardBatterDto[];
  topBowlers: ScorecardBowlerDto[];
  boundaryCounts: { fours: number; sixes: number; total: number };
  dotBalls: number;
}

export interface ScorecardDto {
  matchId: string;
  title: string;
  cycleId: string | null;
  cycleNumber: number | null;
  matchStatus: MatchStatusValue;
  format: string;
  venue: string;
  resultSummary: string | null;
  homeTeam: TeamDto;
  awayTeam: TeamDto;
  innings: ScorecardInningsDto[];
}

/** Commentary -------------------------------------------------------------- */

export interface CommentaryItemDto {
  id: string;
  seq: number;
  cycleId: string;
  innings: number;
  over: number;
  ballInOver: number;
  slotLabel: string;
  eventType: BallEventType;
  badge: string;
  isWicket: boolean;
  isBoundary: boolean;
  isExtra: boolean;
  text: string;
  source: string;
  score: { runs: number; wickets: number; overs: string };
  batterName: string;
  bowlerName: string;
  dismissedPlayerName: string | null;
  timestamp: string;
}

export interface CommentaryResponseDto {
  matchId: string;
  cycleId: string | null;
  cycleNumber: number | null;
  items: CommentaryItemDto[];
  nextBeforeSeq: number | null;
  hasMore: boolean;
  latestSeq: number;
}

/** Statistics -------------------------------------------------------------- */

export interface OverSummaryDto {
  over: number;
  runs: number;
  wickets: number;
  cumulativeRuns: number;
  cumulativeWickets: number;
}

export interface InningsStatsDto {
  number: number;
  battingTeamId: string;
  bowlingTeamId: string;
  totalRuns: number;
  wickets: number;
  legalBalls: number;
  overs: string;
  runRate: number;
  extras: { wides: number; noBalls: number; byes: number; legByes: number; total: number };
  boundaryCounts: { fours: number; sixes: number; total: number };
  dotBalls: number;
  overByOver: OverSummaryDto[];
  topBatters: ScorecardBatterDto[];
  topBowlers: ScorecardBowlerDto[];
  currentPartnership: PartnershipDto | null;
  fallOfWickets: FallOfWicketDto[];
}

export interface MatchStatsDto {
  matchId: string;
  cycleId: string | null;
  cycleNumber: number | null;
  status: MatchStatusValue;
  generatedAt: string;
  innings: InningsStatsDto[];
}

export interface PartnershipsResponseDto {
  matchId: string;
  cycleId: string | null;
  innings: Array<{ number: number; partnerships: PartnershipDto[] }>;
}

export interface CyclesResponseDto {
  matchId: string;
  currentCycleId: string | null;
  cycles: MatchCycleDto[];
}

export interface BallsResponseDto {
  balls: BallDto[];
}

/** Admin ------------------------------------------------------------------- */

export interface AdminDashboardDto {
  users: { total: number; admins: number; fans: number; newLast7Days: number };
  teams: number;
  players: number;
  matches: { total: number; live: number; upcoming: number; completed: number };
  deliveries: { total: number; today: number; cycles: number };
  simulator: AdminSimulatorStatusDto;
  system: AdminSystemHealthDto;
  recentAuditLogs: AuditLogDto[];
}

export interface AdminSimulatorStatusDto {
  matchId: string;
  matchStatus: MatchStatusValue;
  running: boolean;
  instanceId: string | null;
  heartbeatAt: string | null;
  intervalMs: number;
  pauseAllowed: boolean;
  desiredState: 'RUNNING' | 'PAUSED';
  current: {
    cycleId: string | null;
    cycleNumber: number | null;
    inningsNumber: number | null;
    lastSeq: number;
    lastBallAt: string | null;
  };
  serverTime: string;
}

export interface AdminSystemHealthDto {
  status: 'ok' | 'degraded';
  uptimeSeconds: number;
  timestamp: string;
  version: string;
  node: string;
  database: { ok: boolean; latencyMs: number | null; error?: string };
  redis: { ok: boolean; enabled: boolean; latencyMs: number | null; error?: string };
  simulator: {
    running: boolean;
    heartbeatAt: string | null;
    lastBallAt: string | null;
    lastSeq: number | null;
  };
}

export interface AuditLogDto {
  id: string;
  actorId: string | null;
  actorName: string | null;
  actorEmail: string | null;
  action: string;
  entityType: string | null;
  entityId: string | null;
  metadata: Record<string, unknown> | null;
  ip: string | null;
  requestId: string | null;
  createdAt: string;
}

export interface AdminTeamListDto {
  teams: TeamDto[];
}

export interface AdminPlayerListDto {
  players: PlayerDto[];
  total: number;
}
