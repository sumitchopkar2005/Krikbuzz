import Link from 'next/link';
import { CalendarClock, ChevronRight, MapPin } from 'lucide-react';
import type { InningsSummaryDto, MatchListItemDto, TeamDto } from '@krikbuzz/contracts';
import { formatDateShort, formatDateTime, formatUptime, cn } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { StatusBadge } from './status-badge';
import { TeamCrest } from './team-crest';

function findInnings(innings: InningsSummaryDto[], teamId: string): InningsSummaryDto | undefined {
  return innings.find((entry) => entry.battingTeamId === teamId);
}

function TeamRow({
  team,
  innings,
  match,
}: {
  team: TeamDto;
  innings: InningsSummaryDto | undefined;
  match: MatchListItemDto;
}) {
  const live = match.live;
  const isBatting = live?.battingTeamId === team.id;
  const isYetToBat = match.status === 'upcoming' || (!innings && match.status === 'live');
  return (
    <div className="flex items-center justify-between gap-3">
      <div className="flex min-w-0 items-center gap-2.5">
        <TeamCrest team={team} size="md" />
        <div className="min-w-0">
          <p className="truncate text-[15px] font-semibold leading-tight">{team.name}</p>
          <p className="mt-0.5 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
            {team.shortName}
          </p>
        </div>
      </div>
      <div className="shrink-0 text-right">
        {innings ? (
          <>
            <p className="score-num text-xl font-bold">
              {innings.totalRuns}
              <span className="text-muted-foreground">/{innings.wickets}</span>
            </p>
            <p className="mt-1 text-[11px] tabular-nums leading-none text-muted-foreground">
              {innings.overs} ov{innings.status === 'COMPLETED' && match.status !== 'completed' ? ' · ended' : ''}
            </p>
          </>
        ) : (
          <p className="text-xs text-muted-foreground">{isYetToBat ? 'Yet to bat' : '—'}</p>
        )}
        {isBatting ? <p className="mt-1 text-[10px] font-bold uppercase tracking-wider text-accent">Batting</p> : null}
      </div>
    </div>
  );
}

function liveSummary(match: MatchListItemDto): string | null {
  const live = match.live;
  if (!live) return null;
  const batting = match.innings.find((entry) => entry.battingTeamId === live.battingTeamId);
  const target = match.target ?? null;
  if (target !== null && batting) {
    const runsNeeded = target - live.score.runs;
    const legalBalls =
      Math.round(Number(live.score.overs.split('.')[0] ?? 0)) * 6 + Number(live.score.overs.split('.')[1] ?? 0);
    const ballsLeft = Math.max(0, match.oversPerInnings * 6 - legalBalls);
    if (runsNeeded > 0 && ballsLeft > 0) return `Chasing ${target} · need ${runsNeeded} from ${ballsLeft} balls`;
  }
  return `Run rate ${formatRunRate(batting)}`;
}

function formatRunRate(innings: InningsSummaryDto | undefined): string {
  if (!innings) return '—';
  return Number.isFinite(innings.runRate) ? innings.runRate.toFixed(2) : '—';
}

export function MatchCard({ match }: { match: MatchListItemDto }) {
  const isUpcoming = match.status === 'upcoming';
  const summary = liveSummary(match);

  return (
    <Link
      href={`/matches/${match.id}`}
      className="group flex h-full flex-col rounded-lg border border-border bg-card p-4 text-card-foreground shadow-card transition-all hover:-translate-y-0.5 hover:border-pitch-400/70 hover:shadow-lift focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background sm:p-5"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <Badge variant="outline">{match.format}</Badge>
          {match.isSimulated ? (
            <span className="truncate text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
              Simulated
            </span>
          ) : null}
        </div>
        <StatusBadge status={match.status} />
      </div>

      <div className="mt-4 flex flex-1 flex-col justify-center gap-3">
        <TeamRow team={match.homeTeam} innings={findInnings(match.innings, match.homeTeam.id)} match={match} />
        <TeamRow team={match.awayTeam} innings={findInnings(match.innings, match.awayTeam.id)} match={match} />
      </div>

      <div className="mt-4 border-t border-border pt-3">
        {match.status === 'completed' && match.resultSummary ? (
          <p className="text-sm font-medium leading-snug text-foreground">{match.resultSummary}</p>
        ) : null}
        {match.status === 'live' && summary ? (
          <p className="text-sm font-medium leading-snug text-accent">{summary}</p>
        ) : null}
        {match.status === 'innings_break' ? (
          <p className="text-sm font-medium leading-snug text-amber-700 dark:text-amber-300">
            Innings break · second innings starting soon
          </p>
        ) : null}
        {match.status === 'abandoned' ? (
          <p className="text-sm font-medium text-muted-foreground">No result · simulated abandonment</p>
        ) : null}
        {isUpcoming ? (
          <p className="text-sm font-medium text-sky-700 dark:text-sky-300">
            Starts {formatDateTime(match.scheduledStart)}
          </p>
        ) : null}
        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
          <span className="inline-flex min-w-0 items-center gap-1">
            <MapPin className="size-3.5 shrink-0" aria-hidden />
            <span className="truncate">{match.venue}</span>
          </span>
          <span className="inline-flex items-center gap-1">
            <CalendarClock className="size-3.5 shrink-0" aria-hidden />
            <span>
              {isUpcoming
                ? formatDateShort(match.scheduledStart)
                : `${formatDateShort(match.scheduledStart)} · ${match.oversPerInnings} overs`}
            </span>
          </span>
        </div>
        {match.status === 'live' && match.live?.lastBallAt ? (
          <p className="mt-2 text-[11px] text-muted-foreground">
            Last delivery{' '}
            {formatUptime(Math.max(0, Math.round((Date.now() - new Date(match.live.lastBallAt).getTime()) / 1000)))}{' '}
            before this page loaded
          </p>
        ) : null}
      </div>

      <div
        className={cn(
          'mt-3 inline-flex items-center gap-1 text-xs font-semibold text-accent',
          'group-hover:gap-2 transition-all',
        )}
      >
        {match.status === 'completed' ? 'View result' : isUpcoming ? 'Match details' : 'Open match centre'}
        <ChevronRight className="size-3.5" aria-hidden />
      </div>
    </Link>
  );
}
