'use client';

import type { MatchDetailDto, TeamDto } from '@krikbuzz/contracts';
import { Badge } from '@/components/ui/badge';
import { StatusBadge } from '@/components/match/status-badge';
import { TeamCrest } from '@/components/match/team-crest';
import { ballHeadline } from '@/lib/ball-text';
import type { FeedConnection, MatchFeed } from '@/lib/live-feed';
import { useNow } from '@/lib/live-feed';
import { cn, formatDateTime, formatUptime, relativeSeconds } from '@/lib/utils';

function TeamBlock({ team, match, align }: { team: TeamDto; match: MatchDetailDto; align: 'left' | 'right' }) {
  const innings = match.innings.find((entry) => entry.battingTeamId === team.id);
  const isBatting =
    match.live?.battingTeamId === team.id && (match.status === 'live' || match.status === 'innings_break');
  return (
    <div
      className={cn(
        'flex min-w-0 flex-col gap-2',
        align === 'right' ? 'items-end text-right' : 'items-start text-left',
      )}
    >
      <div className={cn('flex w-full min-w-0 flex-col items-center gap-1 sm:flex-row sm:gap-3', align === 'right' && 'sm:flex-row-reverse')}>
        <TeamCrest team={team} size="xl" className="size-11 bg-navy-800 ring-white/15 sm:size-14 lg:size-20" />
        <div className="min-w-0">
          <p className="hidden truncate font-display text-sm font-bold leading-tight text-white sm:block sm:text-xl">{team.name}</p>
          <p className="text-center text-xs font-semibold uppercase tracking-wider text-slate-300 sm:text-left sm:text-[11px] sm:text-slate-400">
            {team.shortName}
            {isBatting ? <span className="block text-[10px] text-pitch-300 lg:ml-2 lg:inline">Batting</span> : null}
          </p>
        </div>
      </div>
      {innings ? (
        <p className="w-full text-center text-xs tabular-nums text-slate-300 sm:w-auto sm:text-sm">
          <span className="font-semibold text-white">
            {innings.totalRuns}/{innings.wickets}
          </span>{' '}
          <span className="block lg:inline">({innings.overs} ov)</span>
        </p>
      ) : (
        <p className="text-xs text-slate-400">{match.status === 'upcoming' ? 'Squad announced' : 'Yet to bat'}</p>
      )}
    </div>
  );
}

function connectionText(connection: FeedConnection, dataUpdatedAt: number, now: number): string {
  const age = dataUpdatedAt ? relativeSeconds(new Date(dataUpdatedAt).toISOString(), now) : 'syncing';
  switch (connection) {
    case 'reconnecting':
      return `Reconnecting · showing last saved score (${age})`;
    case 'offline':
      return `Offline · showing last saved score (${age})`;
    case 'paused':
      return `Updates paused while tab is hidden · ${age}`;
    case 'disabled':
      return 'Auto-refresh is off in your settings · showing the last saved score';
    case 'syncing':
      return `Updating… · ${age}`;
    case 'connecting':
      return 'Connecting…';
    default:
      return `Live updates every 2.5s · updated ${age}`;
  }
}

export function MatchHeader({ feed }: { feed: MatchFeed }) {
  const { match, connection, dataUpdatedAt, lastBall } = feed;
  const now = useNow(1000);
  if (!match) return null;

  const live = match.live;
  const isLive = match.status === 'live' || match.status === 'innings_break';
  const lastDeliverySeconds = live?.lastUpdatedAt
    ? Math.max(0, Math.round((now - new Date(live.lastUpdatedAt).getTime()) / 1000))
    : null;

  return (
    <header className="relative overflow-hidden rounded-xl border border-white/10 bg-navy-900 text-slate-100 shadow-lift">
      <div className="pitch-pattern pointer-events-none absolute inset-0" aria-hidden />

      {lastBall ? (
        <div
          key={lastBall.id}
          className="pointer-events-none absolute right-3 top-14 z-10 hidden animate-kb-flash rounded-lg border border-white/15 bg-navy-950/95 px-4 py-2.5 text-right shadow-lift sm:block"
          aria-hidden
        >
          <p className="font-display text-lg font-bold leading-none text-white">{ballHeadline(lastBall)}</p>
          <p className="mt-1 text-[11px] text-slate-300">
            Over {lastBall.over}, ball {lastBall.ballInOver} · {lastBall.totalRuns} {lastBall.totalRuns === 1 ? 'run' : 'runs'} ·{' '}
            {lastBall.score.runs}/{lastBall.score.wickets}
          </p>
        </div>
      ) : null}

      <div className="relative p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <Badge variant="outline" className="border-white/20 text-slate-300">
              {match.format} · {match.oversPerInnings} overs
            </Badge>
            <span className="text-xs font-medium uppercase tracking-wide text-slate-400">Simulated</span>
            <span className="hidden truncate text-xs text-slate-400 sm:inline">· {match.venue}</span>
          </div>
          <div className="flex flex-wrap items-center justify-end gap-2">
            <StatusBadge status={match.status} />
            {isLive && live ? (
              <span className="text-[11px] font-medium text-slate-400">
                Cycle {live.cycleNumber} · Innings {live.inningsNumber} · Seq #{live.lastSeq}
              </span>
            ) : match.currentCycle ? (
              <span className="text-[11px] font-medium text-slate-400">Cycle {match.currentCycle.cycleNumber}</span>
            ) : null}
          </div>
        </div>

        <h1 className="mt-4 break-words font-display text-lg font-bold leading-tight text-white sm:text-2xl">
          {match.title}
        </h1>

        <div className="mt-4 grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 sm:mt-5 sm:gap-5">
          <TeamBlock team={match.homeTeam} match={match} align="left" />

          <div className="min-w-0 max-w-[7rem] text-center sm:max-w-[11rem]">
            {isLive && live ? (
              <>
                <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-slate-400">
                  {match.status === 'innings_break' ? 'Innings break' : `Innings ${live.inningsNumber}`}
                </p>
                <p
                  className="score-num mt-1.5 text-4xl font-bold text-white sm:text-5xl"
                  aria-live="polite"
                  aria-atomic="true"
                >
                  {live.score.runs}
                  <span className="text-slate-400">/{live.score.wickets}</span>
                </p>
                <p className="mt-1.5 text-xs tabular-nums text-slate-300 sm:text-sm">{live.score.overs} overs</p>
              </>
            ) : match.status === 'upcoming' ? (
              <>
                <p className="font-display text-2xl font-bold text-slate-400">vs</p>
                <p className="mt-2 text-[11px] leading-snug text-slate-300">{formatDateTime(match.scheduledStart)}</p>
              </>
            ) : (
              <>
                <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-slate-400">
                  {match.status === 'abandoned' ? 'Abandoned' : 'Result'}
                </p>
                <p className="mt-1.5 text-sm font-semibold leading-snug text-pitch-300">
                  {match.result?.summary ?? 'No result recorded'}
                </p>
              </>
            )}
          </div>

          <TeamBlock team={match.awayTeam} match={match} align="right" />
        </div>

        {isLive && live ? (
          <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 rounded-lg border border-white/10 bg-white/[0.05] px-3.5 py-2.5 text-xs sm:text-[13px]">
            <span className="text-slate-300">
              CRR <span className="font-semibold tabular-nums text-white">{live.runRate.toFixed(2)}</span>
            </span>
            {live.target !== null && live.runsRemaining !== null && live.ballsRemaining !== null ? (
              <>
                <span className="font-medium text-pitch-200">
                  {live.runsRemaining === 0
                    ? 'Target reached'
                    : `Need ${live.runsRemaining} from ${live.ballsRemaining} balls`}
                </span>
                {live.requiredRunRate !== null && live.runsRemaining > 0 ? (
                  <span className="text-slate-300">
                    RRR <span className="font-semibold tabular-nums text-white">{live.requiredRunRate.toFixed(2)}</span>
                  </span>
                ) : null}
                <span className="text-slate-400">Target {live.target}</span>
              </>
            ) : null}
            {live.partnership && live.partnership.runs >= 0 && live.inningsNumber > 0 ? (
              <span className="text-slate-300">
                Partnership <span className="font-semibold tabular-nums text-white">{live.partnership.runs}</span> (
                {live.partnership.balls})
              </span>
            ) : null}
            {live.freeHit ? <Badge variant="warning">Free hit</Badge> : null}
          </div>
        ) : null}

        <div className="mt-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-[11px] text-slate-400">
          <span className="inline-flex items-center gap-2">
            <span
              className={cn(
                'inline-block size-1.5 rounded-full',
                connection === 'live'
                  ? 'bg-pitch-400'
                  : connection === 'reconnecting' || connection === 'offline'
                    ? 'bg-amber-400'
                    : 'bg-slate-400',
              )}
              aria-hidden
            />
            {isLive
              ? connectionText(connection, dataUpdatedAt, now)
              : `Updated ${relativeSeconds(new Date(dataUpdatedAt || Date.now()).toISOString(), now)}`}
          </span>
          <span>
            {lastDeliverySeconds !== null
              ? `Last delivery ${formatUptime(lastDeliverySeconds)} ago`
              : 'No deliveries yet'}
            {match.toss
              ? ` · ${match.toss.winnerTeamName} won the toss and chose to ${match.toss.decision === 'BAT' ? 'bat' : 'bowl'}`
              : ''}
          </span>
        </div>
      </div>
    </header>
  );
}
