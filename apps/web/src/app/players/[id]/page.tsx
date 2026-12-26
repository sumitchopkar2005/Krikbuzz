'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { ROLE_LABELS } from '@krikbuzz/shared';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/feedback';
import { SimulatedNote } from '@/components/match/simulated-note';
import { TeamCrest } from '@/components/match/team-crest';
import { ApiError, errorMessage } from '@/lib/api';
import { usePlayerQuery } from '@/lib/api-hooks';
import { cn, formatDateShort, initials } from '@/lib/utils';

function PlayerAvatar({
  name,
  imageUrl,
  color,
  className,
}: {
  name: string;
  imageUrl: string | null;
  color: string;
  className?: string;
}) {
  if (imageUrl) {
    return (
      <img
        src={imageUrl}
        alt={`${name} profile`}
        className={cn('size-20 shrink-0 rounded-full object-cover ring-2 ring-white/20 sm:size-24', className)}
      />
    );
  }
  return (
    <span
      className={cn(
        'flex size-20 shrink-0 items-center justify-center rounded-full font-display text-2xl font-bold text-white ring-2 ring-white/20 sm:size-24 sm:text-3xl',
        className,
      )}
      style={{ backgroundColor: color }}
      aria-hidden
    >
      {initials(name)}
    </span>
  );
}

function StatBox({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-lg border border-border bg-card px-3.5 py-3">
      <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">{label}</p>
      <p className="score-num mt-1.5 text-2xl font-bold">{value}</p>
      {hint ? <p className="mt-0.5 text-[11px] text-muted-foreground">{hint}</p> : null}
    </div>
  );
}

export default function PlayerPage() {
  const params = useParams<{ id: string }>();
  const id = typeof params.id === 'string' ? decodeURIComponent(params.id) : '';
  const { data, isLoading, isError, error, refetch } = usePlayerQuery(id);

  const back = (
    <Link
      href="/teams"
      className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground"
    >
      <ArrowLeft className="size-4" aria-hidden /> All teams
    </Link>
  );

  if (isLoading && !data) {
    return (
      <div className="page-container space-y-4 py-6 sm:py-8" aria-busy="true" aria-label="Loading player">
        {back}
        <Skeleton className="h-44 w-full" />
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {Array.from({ length: 8 }).map((_, index) => (
            <Skeleton key={index} className="h-20" />
          ))}
        </div>
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (isError && !data) {
    const notFound = error instanceof ApiError && error.status === 404;
    return (
      <div className="page-container py-6 sm:py-8">
        {back}
        <ErrorState
          className="mt-6"
          title={notFound ? 'Player not found' : 'We could not load this player'}
          message={notFound ? `No player exists with the id "${id}".` : errorMessage(error)}
          onRetry={notFound ? undefined : () => void refetch()}
        />
      </div>
    );
  }

  if (!data) return null;
  const player = data.player;
  const career = player.career;

  return (
    <div className="page-container space-y-6 py-6 sm:py-8">
      <div className="flex flex-wrap items-center justify-between gap-2">
        {back}
        {player.team ? (
          <Link
            href={`/teams/${player.team.id}`}
            className="inline-flex items-center gap-2 text-sm font-medium text-muted-foreground hover:text-foreground"
          >
            <TeamCrest team={player.team} size="sm" /> {player.team.name}
          </Link>
        ) : null}
      </div>

      <section className="relative overflow-hidden rounded-xl border border-white/10 bg-navy-900 text-slate-100 shadow-lift">
        <div className="pitch-pattern pointer-events-none absolute inset-0" aria-hidden />
        <div className="relative flex flex-col gap-5 p-5 sm:flex-row sm:items-center sm:p-7">
          <PlayerAvatar
            name={player.fullName}
            imageUrl={player.imageUrl}
            color={player.team?.primaryColor ?? '#132B49'}
          />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="outline" className="border-white/20 text-slate-300">
                #{player.jerseyNumber}
              </Badge>
              <Badge variant="accent">{ROLE_LABELS[player.role]}</Badge>
              {player.isSynthetic ? (
                <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                  Synthetic player profile
                </span>
              ) : null}
            </div>
            <h1 className="mt-2 font-display text-3xl font-bold leading-tight text-white sm:text-4xl">
              {player.fullName}
            </h1>
            <p className="mt-2 text-sm text-slate-300">
              {player.team ? `${player.team.name} · ` : ''}
              {player.battingStyle}
              {player.bowlingStyle ? ` · ${player.bowlingStyle}` : ''}
            </p>
            {player.team ? (
              <Link
                href={`/teams/${player.team.id}`}
                className="mt-3 inline-flex items-center gap-2 text-sm font-semibold text-pitch-300 hover:text-white"
              >
                <TeamCrest team={player.team} size="xs" className="bg-navy-800 ring-white/20" /> View{' '}
                {player.team.shortName} squad
              </Link>
            ) : null}
          </div>
          <dl className="grid shrink-0 grid-cols-2 gap-5 rounded-lg border border-white/10 bg-white/[0.05] px-5 py-3 text-center">
            <div>
              <dd className="score-num text-3xl font-bold text-white">{career.matches}</dd>
              <dt className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">Matches</dt>
            </div>
            <div>
              <dd className="score-num text-3xl font-bold text-pitch-300">{career.runs}</dd>
              <dt className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">Runs</dt>
            </div>
            <div>
              <dd className="score-num text-3xl font-bold text-white">{career.wickets}</dd>
              <dt className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">Wickets</dt>
            </div>
            <div>
              <dd className="score-num text-3xl font-bold text-white">{career.highestScore}</dd>
              <dt className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">High score</dt>
            </div>
          </dl>
        </div>
      </section>

      <section aria-labelledby="career-heading">
        <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 id="career-heading" className="font-display text-xl font-bold">
              Simulated career statistics
            </h2>
            <p className="mt-0.5 text-sm text-muted-foreground">
              Calculated from batting and bowling records in saved simulated matches. These are not real-world career
              figures.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <StatBox label="Innings batted" value={String(career.inningsBatted)} hint={`${career.notOuts} not out`} />
          <StatBox label="Runs" value={String(career.runs)} hint={`${career.ballsFaced} balls faced`} />
          <StatBox
            label="Batting average"
            value={career.battingAverage === null ? '—' : career.battingAverage.toFixed(2)}
            hint="Runs per completed innings"
          />
          <StatBox label="Strike rate" value={career.strikeRate.toFixed(2)} hint="Runs per 100 balls" />
          <StatBox
            label="Boundaries"
            value={`${career.fours}×4 · ${career.sixes}×6`}
            hint={`${career.fifties} fifties · ${career.hundreds} hundreds`}
          />
          <StatBox
            label="Innings bowled"
            value={String(career.inningsBowled)}
            hint={`${career.oversBowled} overs · ${career.maidens} maidens`}
          />
          <StatBox
            label="Best bowling"
            value={
              career.bestBowlingWickets === null ? '—' : `${career.bestBowlingWickets}/${career.bestBowlingRuns ?? 0}`
            }
            hint={`${career.wickets} wickets · ${career.runsConceded} runs conceded`}
          />
          <StatBox
            label="Economy"
            value={career.economy.toFixed(2)}
            hint={`${career.wides} wides · ${career.noBalls} no-balls`}
          />
        </div>
      </section>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle>Recent performances</CardTitle>
        </CardHeader>
        <CardContent className="px-0 pb-0 sm:px-0 sm:pb-0">
          {player.recentPerformances.length === 0 ? (
            <div className="px-4 pb-5 sm:px-5">
              <EmptyState
                title="No performances recorded yet"
                description="This player has not batted or bowled in a saved simulated match. Figures update as matches are simulated."
              />
            </div>
          ) : (
            <div className="table-scroll">
              <table className="kb-table min-w-[640px]">
                <caption className="sr-only">Recent simulated performances by {player.fullName}</caption>
                <thead>
                  <tr>
                    <th scope="col">Match</th>
                    <th scope="col" className="text-right">
                      Batting
                    </th>
                    <th scope="col" className="text-right">
                      SR
                    </th>
                    <th scope="col" className="hidden sm:table-cell">
                      Status
                    </th>
                    <th scope="col" className="text-right">
                      Bowling
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {player.recentPerformances.map((performance) => (
                    <tr key={`${performance.cycleId}-${performance.inningsNumber}`}>
                      <td>
                        <Link
                          href={`/matches/${performance.matchId}`}
                          className="font-semibold hover:text-accent hover:underline"
                        >
                          {performance.matchTitle}
                        </Link>
                        <p className="text-[11px] text-muted-foreground">
                          Innings {performance.inningsNumber} · {formatDateShort(performance.startedAt)}
                        </p>
                      </td>
                      <td className="text-right tabular-nums">
                        <span className="score-num text-base font-bold">{performance.runs}</span>
                        <span className="text-muted-foreground"> ({performance.balls})</span>
                      </td>
                      <td className="text-right tabular-nums">{performance.strikeRate.toFixed(2)}</td>
                      <td className="hidden text-xs text-muted-foreground sm:table-cell">
                        {performance.status.replaceAll('_', ' ').toLowerCase()}
                      </td>
                      <td className="text-right tabular-nums">
                        {performance.didBowl ? (
                          <>
                            <span className="score-num text-base font-bold">
                              {performance.wickets}/{performance.runsConceded}
                            </span>
                            <span className="text-muted-foreground"> ({performance.legalBallsBowled} balls)</span>
                          </>
                        ) : (
                          <span className="text-muted-foreground">Did not bowl</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      <SimulatedNote />
    </div>
  );
}
