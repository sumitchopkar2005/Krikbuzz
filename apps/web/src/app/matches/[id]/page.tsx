'use client';

import Link from 'next/link';
import { Activity, ArrowRight, BarChart3, CalendarClock, MessageSquareText, Radio, Users } from 'lucide-react';
import type { BatterLiveDto, BowlerLiveDto, LiveSnapshotDto, MatchDetailDto } from '@krikbuzz/contracts';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { BallBadge } from '@/components/match/ball-badge';
import { TeamCrest } from '@/components/match/team-crest';
import { RecentBallsRail } from '@/components/match/recent-balls';
import { useMatchContext } from '@/components/match/match-context';
import { ballHeadline } from '@/lib/ball-text';
import { formatClock, formatDateTime } from '@/lib/utils';

function BatterRow({ batter, bowlerName }: { batter: BatterLiveDto; bowlerName?: string }) {
  return (
    <div className="flex min-w-0 items-center justify-between gap-2 py-2.5 sm:gap-3">
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold sm:text-[15px]">
          {batter.name}
          {batter.isStriker ? (
            <span className="ml-1 text-accent" aria-label="on strike">
              *
            </span>
          ) : null}
        </p>
        <p className="text-[11px] text-muted-foreground">
          {batter.isStriker ? 'On strike' : 'Non-striker'}
          {batter.isStriker && bowlerName ? ` · facing ${bowlerName}` : ''}
        </p>
      </div>
      <div className="flex shrink-0 items-center gap-3 text-right text-sm tabular-nums sm:gap-5">
        <div>
          <p className="score-num text-lg font-bold sm:text-xl">{batter.runs}</p>
          <p className="text-[10px] uppercase tracking-wide text-muted-foreground">Runs</p>
        </div>
        <div>
          <p className="score-num text-lg font-semibold sm:text-xl">{batter.balls}</p>
          <p className="text-[10px] uppercase tracking-wide text-muted-foreground">Balls</p>
        </div>
        <div className="hidden sm:block">
          <p className="score-num text-xl font-semibold">
            {batter.fours}/{batter.sixes}
          </p>
          <p className="text-[10px] uppercase tracking-wide text-muted-foreground">4s/6s</p>
        </div>
        <div className="w-12 sm:w-14">
          <p className="score-num text-lg font-semibold sm:text-xl">{batter.strikeRate.toFixed(1)}</p>
          <p className="text-[10px] uppercase tracking-wide text-muted-foreground">SR</p>
        </div>
      </div>
    </div>
  );
}

function BowlerLine({ bowler }: { bowler: BowlerLiveDto }) {
  const figures = [
    { label: 'O', value: bowler.overs },
    { label: 'M', value: String(bowler.maidens) },
    { label: 'R', value: String(bowler.runsConceded) },
    { label: 'W', value: String(bowler.wickets) },
    { label: 'Econ', value: bowler.economy.toFixed(2) },
  ];
  return (
    <div className="min-w-0 rounded-lg border border-border bg-surface px-3.5 py-3">
      <div className="flex items-center justify-between gap-2 sm:gap-3">
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold">{bowler.name}</p>
          <p className="text-[11px] text-muted-foreground">
            Bowling
            {bowler.wides > 0 ? ` · ${bowler.wides} wide${bowler.wides === 1 ? '' : 's'}` : ''}
            {bowler.noBalls > 0 ? ` · ${bowler.noBalls} no-ball${bowler.noBalls === 1 ? '' : 's'}` : ''}
          </p>
        </div>
        <dl className="flex shrink-0 items-center gap-2.5 text-right sm:gap-4">
          {figures.map((figure) => (
            <div key={figure.label}>
              <dd className="score-num text-base font-bold tabular-nums sm:text-lg">{figure.value}</dd>
              <dt className="text-[10px] uppercase tracking-wide text-muted-foreground">{figure.label}</dt>
            </div>
          ))}
        </dl>
      </div>
    </div>
  );
}

function AtTheCrease({ live }: { live: LiveSnapshotDto }) {
  return (
    <Card>
      <CardHeader className="pb-1">
        <CardTitle>At the crease</CardTitle>
      </CardHeader>
      <CardContent>
        {live.striker || live.nonStriker ? (
          <div className="divide-y divide-border">
            {live.striker ? <BatterRow batter={live.striker} bowlerName={live.bowler?.name} /> : null}
            {live.nonStriker ? <BatterRow batter={live.nonStriker} /> : null}
          </div>
        ) : (
          <p className="py-3 text-sm text-muted-foreground">No batters are at the crease for this snapshot.</p>
        )}
        {live.bowler ? (
          <div className="mt-3">
            <BowlerLine bowler={live.bowler} />
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}

function LiveTab({ match }: { match: MatchDetailDto }) {
  const live = match.live;
  if (!live) return null;
  const battingTeam = [match.homeTeam, match.awayTeam].find((team) => team.id === live.battingTeamId);
  const bowlingTeam = [match.homeTeam, match.awayTeam].find((team) => team.id === live.bowlingTeamId);

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
      <div className="min-w-0 space-y-4">
        <AtTheCrease live={live} />

        <Card>
          <CardHeader className="pb-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <CardTitle>Recent deliveries</CardTitle>
                <p className="mt-1 text-xs text-muted-foreground">
                  {battingTeam?.shortName ?? 'Batting'} batting vs {bowlingTeam?.shortName ?? 'Bowling'} · latest over
                  on the right
                </p>
              </div>
              <Link
                href={`/matches/${match.id}/commentary`}
                className="inline-flex items-center gap-1 text-xs font-semibold text-accent hover:underline"
              >
                Ball-by-ball commentary <ArrowRight className="size-3.5" aria-hidden />
              </Link>
            </div>
          </CardHeader>
          <CardContent>
            <RecentBallsRail balls={live.recentBalls} />
            {live.recentBalls.length > 0 ? (
              <div className="mt-4 divide-y divide-border border-t border-border">
                {[...live.recentBalls]
                  .slice(-4)
                  .reverse()
                  .map((ball) => (
                    <div key={ball.id} className="flex items-center gap-3 py-2.5">
                      <BallBadge ball={ball} size="md" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium">
                          {ballHeadline(ball)}
                          <span className="ml-2 text-xs font-normal text-muted-foreground">
                            Over {ball.over}, ball {ball.ballInOver} · {ball.legalBall ? 'legal ball' : 'not a legal ball'}
                          </span>
                        </p>
                        <p className="text-[11px] text-muted-foreground">
                          {ball.score.runs}/{ball.score.wickets} after {ball.score.overs} overs · seq #{ball.seq}
                        </p>
                      </div>
                      <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
                        {formatClock(ball.timestamp)}
                      </span>
                    </div>
                  ))}
              </div>
            ) : null}
          </CardContent>
        </Card>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Card>
            <CardHeader className="pb-1">
              <CardTitle>Fall of wickets</CardTitle>
            </CardHeader>
            <CardContent>
              {live.fallOfWickets.length === 0 ? (
                <p className="py-2 text-sm text-muted-foreground">No wickets have fallen in this innings.</p>
              ) : (
                <ul className="space-y-2 py-1">
                  {live.fallOfWickets.map((fow) => (
                    <li key={fow.wicketNumber} className="flex items-start justify-between gap-3 text-sm">
                      <span className="font-semibold tabular-nums">
                        {fow.runs}/{fow.wicketNumber}
                      </span>
                      <span className="text-right text-xs text-muted-foreground">
                        {fow.batterName} · {fow.batterRuns} ({fow.overs} ov)
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-1">
              <CardTitle>Current partnership</CardTitle>
            </CardHeader>
            <CardContent>
              {live.partnership ? (
                <div className="py-1">
                  <p className="score-num text-3xl font-bold">
                    {live.partnership.runs}
                    <span className="ml-1.5 text-base font-semibold text-muted-foreground">
                      ({live.partnership.balls} balls)
                    </span>
                  </p>
                  <p className="mt-2 text-sm text-muted-foreground">
                    {live.partnership.batter1Name} &amp; {live.partnership.batter2Name}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {live.partnership.unbroken
                      ? `Unbroken ${live.partnership.wicketNumber === 0 ? 'opening' : `${live.partnership.wicketNumber}${ordinalSuffix(live.partnership.wicketNumber)}-wicket`} stand`
                      : 'Partnership ended'}
                  </p>
                </div>
              ) : (
                <p className="py-2 text-sm text-muted-foreground">No partnership yet.</p>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      <div className="min-w-0 space-y-4">
        <Card>
          <CardHeader className="pb-1">
            <CardTitle>Latest events</CardTitle>
          </CardHeader>
          <CardContent>
            {live.events.length === 0 ? (
              <p className="py-2 text-sm text-muted-foreground">No events recorded in this cycle yet.</p>
            ) : (
              <ol className="relative space-y-3 border-l border-border py-1 pl-4">
                {live.events.map((event) => (
                  <li key={event.id} className="relative">
                    <span
                      className="absolute -left-[21px] top-1.5 size-2 rounded-full bg-accent ring-4 ring-card"
                      aria-hidden
                    />
                    <p className="text-sm font-semibold leading-snug">{event.title}</p>
                    <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">{event.description}</p>
                    <p className="mt-1 text-[10px] uppercase tracking-wide text-muted-foreground/80">
                      {formatClock(event.createdAt)}
                    </p>
                  </li>
                ))}
              </ol>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-1">
            <CardTitle>Explore this match</CardTitle>
          </CardHeader>
          <CardContent className="grid grid-cols-1 gap-2">
            {[
              {
                href: `/matches/${match.id}/scorecard`,
                label: 'Full scorecard',
                hint: 'Batting, bowling, extras, partnerships',
                icon: BarChart3,
              },
              {
                href: `/matches/${match.id}/commentary`,
                label: 'Commentary',
                hint: 'Every delivery described in order',
                icon: MessageSquareText,
              },
              {
                href: `/matches/${match.id}/stats`,
                label: 'Statistics',
                hint: 'Run progression and top performers',
                icon: Activity,
              },
              {
                href: `/matches/${match.id}/info`,
                label: 'Match info',
                hint: 'Toss, squads and playing XIs',
                icon: Users,
              },
            ].map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="group flex items-center gap-3 rounded-md border border-border px-3 py-2.5 transition-colors hover:border-pitch-400/60 hover:bg-surface"
              >
                <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-secondary text-foreground">
                  <item.icon className="size-4" aria-hidden />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold">{item.label}</span>
                  <span className="block truncate text-xs text-muted-foreground">{item.hint}</span>
                </span>
                <ArrowRight
                  className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5"
                  aria-hidden
                />
              </Link>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function ordinalSuffix(value: number): string {
  const mod100 = value % 100;
  if (mod100 >= 11 && mod100 <= 13) return 'th';
  switch (value % 10) {
    case 1:
      return 'st';
    case 2:
      return 'nd';
    case 3:
      return 'rd';
    default:
      return 'th';
  }
}

function ResultTab({ match }: { match: MatchDetailDto }) {
  const isDemo = match.id === 'demo';
  return (
    <div className="space-y-4">
      <Card className="border-pitch-300/60 dark:border-pitch-500/30">
        <CardContent className="py-5">
          <div className="flex flex-wrap items-start gap-3">
            <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-pitch-100 text-pitch-700 dark:bg-pitch-500/15 dark:text-pitch-300">
              <Radio className="size-5" aria-hidden />
            </span>
            <div className="min-w-0 flex-1">
              <p className="eyebrow">{match.status === 'abandoned' ? 'Abandoned' : 'Final result'}</p>
              <p className="mt-1 font-display text-xl font-bold leading-snug sm:text-2xl">
                {match.result?.summary ?? 'No result was recorded for this match.'}
              </p>
              {match.toss ? <p className="mt-2 text-sm text-muted-foreground">{match.toss.text}</p> : null}
              {isDemo ? (
                <p className="mt-3 text-sm text-muted-foreground">
                  The demo match starts a new cycle automatically after a short pause. Scores, deliveries and sequence
                  numbers continue from this cycle, so earlier deliveries stay available in the scorecard and replay
                  API.
                </p>
              ) : null}
            </div>
          </div>
          <div className="mt-5 flex flex-wrap gap-2">
            <Link
              href={`/matches/${match.id}/scorecard`}
              className="inline-flex h-9 items-center gap-1.5 rounded-md bg-accent px-3.5 text-sm font-semibold text-accent-foreground hover:bg-accent/90"
            >
              Full scorecard <ArrowRight className="size-4" aria-hidden />
            </Link>
            <Link
              href={`/matches/${match.id}/stats`}
              className="inline-flex h-9 items-center gap-1.5 rounded-md border border-border bg-card px-3.5 text-sm font-semibold hover:bg-secondary"
            >
              Match statistics
            </Link>
          </div>
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {match.innings.map((innings) => {
          const team = [match.homeTeam, match.awayTeam].find((entry) => entry.id === innings.battingTeamId);
          if (!team) return null;
          return (
            <Card key={innings.number}>
              <CardContent className="flex items-center justify-between gap-3 py-4">
                <div className="flex min-w-0 items-center gap-3">
                  <TeamCrest team={team} size="lg" />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold">{team.name}</p>
                    <p className="text-xs text-muted-foreground">
                      Innings {innings.number} · {innings.overs} overs
                    </p>
                  </div>
                </div>
                <div className="shrink-0 text-right">
                  <p className="score-num text-3xl font-bold">
                    {innings.totalRuns}
                    <span className="text-muted-foreground">/{innings.wickets}</span>
                  </p>
                  <p className="text-[11px] tabular-nums text-muted-foreground">RR {innings.runRate.toFixed(2)}</p>
                </div>
              </CardContent>
            </Card>
          );
        })}
        {match.innings.length === 0 ? (
          <Card className="sm:col-span-2">
            <CardContent className="py-5 text-sm text-muted-foreground">
              No innings were played in this match.
            </CardContent>
          </Card>
        ) : null}
      </div>
    </div>
  );
}

function UpcomingTab({ match }: { match: MatchDetailDto }) {
  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
      <Card className="min-w-0">
        <CardContent className="py-6">
          <p className="eyebrow">Scheduled fixture</p>
          <p className="mt-2 flex items-center gap-2 font-display text-2xl font-bold leading-tight sm:text-3xl">
            <CalendarClock className="size-6 shrink-0 text-accent" aria-hidden />
            {formatDateTime(match.scheduledStart)}
          </p>
          <p className="mt-2 text-sm text-muted-foreground">
            {match.venue} · {match.format} · {match.oversPerInnings} overs per side
          </p>
          <div className="mt-5 flex items-center gap-4 rounded-lg border border-border bg-surface px-4 py-4">
            <div className="flex min-w-0 flex-1 items-center gap-3">
              <TeamCrest team={match.homeTeam} size="lg" />
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold">{match.homeTeam.name}</p>
                <p className="text-xs text-muted-foreground">Home side</p>
              </div>
            </div>
            <span className="font-display text-lg font-bold text-muted-foreground">vs</span>
            <div className="flex min-w-0 flex-1 flex-row-reverse items-center gap-3 text-right">
              <TeamCrest team={match.awayTeam} size="lg" />
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold">{match.awayTeam.name}</p>
                <p className="text-xs text-muted-foreground">Away side</p>
              </div>
            </div>
          </div>
          <p className="mt-4 text-sm text-muted-foreground">
            This is a simulated fixture. The toss, playing XIs and live score appear here once the match starts.
          </p>
        </CardContent>
      </Card>

      <Card className="min-w-0">
        <CardHeader className="pb-1">
          <CardTitle>Squads</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {[
            { team: match.homeTeam, squad: match.squads.home },
            { team: match.awayTeam, squad: match.squads.away },
          ].map(({ team, squad }) => (
            <div key={team.id}>
              <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">{team.name}</p>
              <ul className="grid grid-cols-1 gap-1.5 sm:grid-cols-2 lg:grid-cols-1">
                {squad.map((player) => (
                  <li key={player.id} className="flex items-center justify-between gap-2 text-sm">
                    <Link
                      href={`/players/${player.id}`}
                      className="truncate font-medium hover:text-accent hover:underline"
                    >
                      {player.fullName}
                    </Link>
                    <span className="shrink-0 text-[11px] uppercase tracking-wide text-muted-foreground">
                      {player.role.replace('_', ' ').toLowerCase()}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}

export default function MatchLivePage() {
  const { match, isError } = useMatchContext();
  if (!match) return null;

  return (
    <div>
      {isError ? (
        <div className="mb-4 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
          Live updates are temporarily unavailable. The score above is the last one we received; we keep retrying
          automatically.
        </div>
      ) : null}

      {match.status === 'live' || match.status === 'innings_break' ? (
        <>
          {match.status === 'innings_break' ? (
            <div className="mb-4 flex items-center gap-2 rounded-md border border-amber-300 bg-amber-50 px-3 py-2.5 text-sm text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
              <Badge variant="warning">Innings break</Badge>
              <span>The first innings is complete. The second innings is about to start.</span>
            </div>
          ) : null}
          <LiveTab match={match} />
        </>
      ) : match.status === 'upcoming' ? (
        <UpcomingTab match={match} />
      ) : (
        <ResultTab match={match} />
      )}
    </div>
  );
}
