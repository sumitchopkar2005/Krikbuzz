'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ArrowLeft, CalendarClock, MapPin } from 'lucide-react';
import { ApiError, errorMessage } from '@/lib/api';
import { ROLE_LABELS } from '@krikbuzz/shared';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/feedback';
import { MatchCard } from '@/components/match/match-card';
import { SimulatedNote } from '@/components/match/simulated-note';
import { TeamCrest } from '@/components/match/team-crest';
import { useTeamQuery } from '@/lib/api-hooks';

export default function TeamDetailPage() {
  const params = useParams<{ id: string }>();
  const identifier = typeof params.id === 'string' ? decodeURIComponent(params.id) : '';
  const { data, isLoading, isError, error, refetch } = useTeamQuery(identifier);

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
      <div className="page-container space-y-4 py-6 sm:py-8" aria-busy="true" aria-label="Loading team">
        {back}
        <Skeleton className="h-48 w-full" />
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
          <Skeleton className="h-96" />
          <Skeleton className="h-96" />
        </div>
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
          title={notFound ? 'Team not found' : 'We could not load this team'}
          message={notFound ? `No team exists with the identifier "${identifier}".` : errorMessage(error)}
          onRetry={notFound ? undefined : () => void refetch()}
        />
      </div>
    );
  }

  if (!data) return null;
  const team = data.team;
  const losses = Math.max(0, team.matchesPlayed - team.wins);

  return (
    <div className="page-container space-y-6 py-6 sm:py-8">
      {back}

      <section className="relative overflow-hidden rounded-xl border border-white/10 bg-navy-900 text-slate-100 shadow-lift">
        <div className="pitch-pattern pointer-events-none absolute inset-0" aria-hidden />
        <div className="relative flex flex-col gap-5 p-5 sm:flex-row sm:items-center sm:p-7">
          <TeamCrest team={team} size="xl" className="bg-navy-800 ring-white/15 !size-20 sm:!size-24" />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="outline" className="border-white/20 text-slate-300">
                {team.shortName}
              </Badge>
              <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                Simulated franchise
              </span>
            </div>
            <h1 className="mt-2 font-display text-3xl font-bold leading-tight text-white sm:text-4xl">{team.name}</h1>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-300">{team.description}</p>
            <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-400">
              {team.homeVenue ? (
                <span className="inline-flex items-center gap-1.5">
                  <MapPin className="size-3.5" aria-hidden /> {team.homeVenue}
                </span>
              ) : null}
              {team.captainName ? (
                <span>
                  Captain: <span className="font-semibold text-slate-200">{team.captainName}</span>
                </span>
              ) : null}
            </div>
          </div>
          <dl className="grid shrink-0 grid-cols-3 gap-4 rounded-lg border border-white/10 bg-white/[0.05] px-4 py-3 text-center sm:gap-6">
            <div>
              <dd className="score-num text-3xl font-bold text-white">{team.playerCount}</dd>
              <dt className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">Squad</dt>
            </div>
            <div>
              <dd className="score-num text-3xl font-bold text-white">{team.matchesPlayed}</dd>
              <dt className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">Played</dt>
            </div>
            <div>
              <dd className="score-num text-3xl font-bold text-pitch-300">
                {team.wins}
                <span className="text-slate-400">–{losses}</span>
              </dd>
              <dt className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">Won–Lost</dt>
            </div>
          </dl>
        </div>
      </section>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        <Card className="min-w-0">
          <CardHeader className="flex-row items-center justify-between pb-2">
            <CardTitle>Roster</CardTitle>
            <span className="text-xs text-muted-foreground">{team.players.length} players</span>
          </CardHeader>
          <CardContent className="px-0 pb-0 sm:px-0 sm:pb-0">
            {team.players.length === 0 ? (
              <p className="px-5 pb-5 text-sm text-muted-foreground">No players are registered for this team yet.</p>
            ) : (
              <div className="table-scroll">
                <table className="kb-table min-w-[560px]">
                  <caption className="sr-only">{team.name} squad roster</caption>
                  <thead>
                    <tr>
                      <th scope="col" className="w-12 text-right">
                        #
                      </th>
                      <th scope="col">Player</th>
                      <th scope="col">Role</th>
                      <th scope="col">Batting</th>
                      <th scope="col">Bowling</th>
                    </tr>
                  </thead>
                  <tbody>
                    {team.players.map((player) => (
                      <tr key={player.id}>
                        <td className="text-right font-display text-base font-bold tabular-nums text-muted-foreground">
                          {player.jerseyNumber}
                        </td>
                        <td>
                          <Link
                            href={`/players/${player.id}`}
                            className="font-semibold hover:text-accent hover:underline"
                          >
                            {player.fullName}
                          </Link>
                        </td>
                        <td>
                          <Badge variant="muted" className="normal-case">
                            {ROLE_LABELS[player.role]}
                          </Badge>
                        </td>
                        <td className="text-xs text-muted-foreground">{player.battingStyle}</td>
                        <td className="text-xs text-muted-foreground">{player.bowlingStyle ?? '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>

        <div className="min-w-0 space-y-4">
          <h2 className="font-display text-lg font-bold">Recent and upcoming matches</h2>
          {team.recentMatches.length === 0 ? (
            <EmptyState
              icon={<CalendarClock className="size-5" aria-hidden />}
              title="No fixtures for this team yet"
              description="Scheduled and completed simulated matches involving this team will appear here."
            />
          ) : (
            <div className="grid grid-cols-1 gap-4">
              {team.recentMatches.map((match) => (
                <MatchCard key={match.id} match={match} />
              ))}
            </div>
          )}
        </div>
      </div>

      <SimulatedNote />
    </div>
  );
}
