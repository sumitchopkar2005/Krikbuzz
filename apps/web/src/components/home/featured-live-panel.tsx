'use client';

import Link from 'next/link';
import { ArrowRight, BarChart3, Radio } from 'lucide-react';
import type { MatchDetailDto, TeamDto } from '@krikbuzz/contracts';
import { MATCH_STATUS_LABELS } from '@krikbuzz/shared';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/feedback';
import { StatusBadge } from '@/components/match/status-badge';
import { TeamCrest } from '@/components/match/team-crest';
import { useMatchFeed, useNow } from '@/lib/live-feed';
import { cn, formatUptime, relativeSeconds } from '@/lib/utils';

function TeamScoreRow({ team, match }: { team: TeamDto; match: MatchDetailDto }) {
  const innings = match.innings.find((entry) => entry.battingTeamId === team.id);
  const isBatting =
    match.live?.battingTeamId === team.id && (match.status === 'live' || match.status === 'innings_break');
  return (
    <div className="flex items-center justify-between gap-3 py-3">
      <div className="flex min-w-0 items-center gap-3">
        <TeamCrest team={team} size="lg" className="bg-navy-800 ring-white/15" />
        <div className="min-w-0">
          <p className="truncate text-base font-semibold text-white sm:text-lg">{team.name}</p>
          <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
            {team.shortName}
            {isBatting ? <span className="ml-2 text-pitch-300">Batting</span> : null}
          </p>
        </div>
      </div>
      <div className="shrink-0 text-right">
        {innings ? (
          <>
            <p className="score-num text-3xl font-bold text-white sm:text-4xl">
              {innings.totalRuns}
              <span className="text-slate-400">/{innings.wickets}</span>
            </p>
            <p className="mt-1 text-xs tabular-nums text-slate-400">
              {innings.overs} overs · RR {Number.isFinite(innings.runRate) ? innings.runRate.toFixed(2) : '—'}
            </p>
          </>
        ) : (
          <p className="text-sm text-slate-400">Yet to bat</p>
        )}
      </div>
    </div>
  );
}

function connectionLabel(connection: string, dataUpdatedAt: number, now: number): string {
  const age = dataUpdatedAt ? relativeSeconds(new Date(dataUpdatedAt).toISOString(), now) : 'syncing';
  switch (connection) {
    case 'reconnecting':
      return `Reconnecting · showing last score, updated ${age}`;
    case 'offline':
      return `You are offline · last update ${age}`;
    case 'paused':
      return `Updates paused while tab is hidden · last update ${age}`;
    case 'disabled':
      return `Auto-refresh is off in your settings · last update ${age}`;
    case 'syncing':
      return `Updating… · ${age}`;
    case 'connecting':
      return 'Connecting to live match…';
    default:
      return `Live · updated ${age}`;
  }
}

export function FeaturedLivePanel() {
  const feed = useMatchFeed('demo');
  const { match } = feed;
  const now = useNow(1000);

  return (
    <section
      aria-labelledby="featured-heading"
      className="relative overflow-hidden rounded-xl border border-white/10 bg-navy-900 text-slate-100 shadow-lift"
    >
      <div className="pitch-pattern pointer-events-none absolute inset-0" aria-hidden />
      <div className="relative grid gap-8 p-5 sm:p-8 lg:grid-cols-[1.05fr_0.95fr] lg:items-center lg:gap-10">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="live" className="gap-1.5">
              <span className="live-dot !bg-white !shadow-none" aria-hidden />
              Always live
            </Badge>
            <span className="rounded-md border border-white/15 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-slate-300">
              Simulated T20
            </span>
          </div>
          <h1
            id="featured-heading"
            className="mt-4 text-balance font-display text-4xl font-bold leading-[1.02] text-white sm:text-5xl"
          >
            Every ball. Live.
            <span className="mt-1 block text-pitch-300">From first delivery to last.</span>
          </h1>
          <p className="mt-4 max-w-xl text-sm leading-relaxed text-slate-300 sm:text-base">
            Krikbuzz Live runs a full simulated T20 around the clock. Each delivery is saved in order, scored by a
            deterministic cricket engine, and turned into a live scorecard, commentary and statistics.
          </p>
          <div className="mt-6 flex flex-wrap gap-2.5">
            <Button asChild variant="accent" size="lg">
              <Link href="/matches/demo">
                <Radio aria-hidden /> Open match centre
              </Link>
            </Button>
            <Button
              asChild
              variant="outline"
              size="lg"
              className="border-white/20 bg-white/5 text-white hover:bg-white/10 hover:text-white"
            >
              <Link href="/matches/demo/scorecard">
                <BarChart3 aria-hidden /> Scorecard
              </Link>
            </Button>
          </div>
          <dl className="mt-7 grid max-w-md grid-cols-3 gap-4 border-t border-white/10 pt-4 text-xs">
            <div>
              <dt className="text-slate-400">Format</dt>
              <dd className="mt-0.5 font-semibold text-white">T20 · 20 overs</dd>
            </div>
            <div>
              <dt className="text-slate-400">Match ID</dt>
              <dd className="mt-0.5 font-mono font-semibold text-white">demo</dd>
            </div>
            <div>
              <dt className="text-slate-400">Data</dt>
              <dd className="mt-0.5 font-semibold text-white">Synthetic</dd>
            </div>
          </dl>
        </div>

        <div className="rounded-lg border border-white/10 bg-navy-950/70 p-4 backdrop-blur-sm sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-slate-400">Featured demo match</p>
            {match ? <StatusBadge status={match.status} /> : <Skeleton className="h-5 w-16 bg-white/10" />}
          </div>

          {feed.isLoading && !match ? (
            <div className="mt-4 space-y-4" aria-busy="true" aria-label="Loading live demo score">
              {[0, 1].map((row) => (
                <div key={row} className="flex items-center justify-between gap-3 py-2">
                  <div className="flex items-center gap-3">
                    <Skeleton className="size-12 rounded-full bg-white/10" />
                    <Skeleton className="h-4 w-36 bg-white/10" />
                  </div>
                  <Skeleton className="h-8 w-20 bg-white/10" />
                </div>
              ))}
            </div>
          ) : !match ? (
            <div className="mt-5 rounded-md border border-white/10 bg-white/5 p-4 text-sm text-slate-300">
              <p className="font-medium text-white">Live score is unavailable right now.</p>
              <p className="mt-1 text-xs text-slate-400">
                The match centre may still be reachable. Check that the API is running, then retry.
              </p>
              <Button
                variant="outline"
                size="sm"
                className="mt-3 border-white/20 bg-white/5 text-white hover:bg-white/10"
                onClick={feed.refetch}
              >
                Retry
              </Button>
            </div>
          ) : (
            <>
              <div className="mt-1 divide-y divide-white/10">
                <TeamScoreRow team={match.homeTeam} match={match} />
                <TeamScoreRow team={match.awayTeam} match={match} />
              </div>

              <div className="mt-2 rounded-md bg-white/[0.06] px-3 py-2.5 text-sm">
                {match.status === 'live' && match.live ? (
                  <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
                    <p className="font-medium text-white">
                      {match.live.target !== null &&
                      match.live.runsRemaining !== null &&
                      match.live.ballsRemaining !== null
                        ? `Need ${match.live.runsRemaining} from ${match.live.ballsRemaining} balls`
                        : `Innings ${match.live.inningsNumber} · CRR ${match.live.runRate.toFixed(2)}`}
                    </p>
                    <p className="text-xs tabular-nums text-slate-300">
                      {match.live.target !== null && match.live.requiredRunRate !== null
                        ? `Target ${match.live.target} · RRR ${match.live.requiredRunRate.toFixed(2)}`
                        : match.live.cycleNumber
                          ? `Cycle ${match.live.cycleNumber}`
                          : null}
                    </p>
                  </div>
                ) : match.result ? (
                  <p className="font-medium text-pitch-200">{match.result.summary}</p>
                ) : (
                  <p className="font-medium text-slate-300">
                    {match.status === 'innings_break'
                      ? 'Innings break · the chase is about to begin'
                      : `Next cycle of the demo starts automatically · ${MATCH_STATUS_LABELS[match.status]}`}
                  </p>
                )}
              </div>

              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="inline-flex items-center gap-2 text-slate-300" aria-live="off">
                  <span
                    className={cn(
                      'inline-block size-1.5 rounded-full',
                      feed.connection === 'live'
                        ? 'bg-pitch-400'
                        : feed.connection === 'reconnecting' || feed.connection === 'offline'
                          ? 'bg-amber-400'
                          : 'bg-slate-400',
                    )}
                    aria-hidden
                  />
                  {connectionLabel(feed.connection, feed.dataUpdatedAt, now)}
                </span>
                <Link
                  href="/matches/demo"
                  className="inline-flex items-center gap-1 font-semibold text-pitch-300 hover:text-white"
                >
                  Full match centre <ArrowRight className="size-3.5" aria-hidden />
                </Link>
              </div>
              {match.status === 'live' && match.live?.lastUpdatedAt ? (
                <p className="mt-1.5 text-[11px] text-slate-400">
                  Last delivery{' '}
                  {formatUptime(Math.max(0, Math.round((now - new Date(match.live.lastUpdatedAt).getTime()) / 1000)))}{' '}
                  ago · Cycle {match.live.cycleNumber} · Sequence #{match.live.lastSeq}
                </p>
              ) : null}
            </>
          )}
        </div>
      </div>
    </section>
  );
}
