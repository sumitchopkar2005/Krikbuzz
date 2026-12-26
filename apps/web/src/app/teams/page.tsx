'use client';

import Link from 'next/link';
import { ArrowRight, Users } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { EmptyState, ErrorState, LoadingCards } from '@/components/ui/feedback';
import { TeamCrest } from '@/components/match/team-crest';
import { SimulatedNote } from '@/components/match/simulated-note';
import { errorMessage } from '@/lib/api';
import { useTeamsQuery } from '@/lib/api-hooks';

export default function TeamsPage() {
  const { data, isLoading, isError, error, refetch } = useTeamsQuery();
  const teams = data?.teams ?? [];

  return (
    <div className="page-container space-y-6 py-6 sm:py-8">
      <div>
        <p className="eyebrow">Franchises</p>
        <h1 className="mt-1 text-3xl font-bold sm:text-4xl">Teams</h1>
        <p className="mt-1.5 max-w-2xl text-sm text-muted-foreground">
          Synthetic T20 franchises with original crests and full squads. Records are counted from completed simulated
          matches in this database.
        </p>
      </div>

      {isError && !data ? (
        <ErrorState title="We could not load teams" message={errorMessage(error)} onRetry={() => void refetch()} />
      ) : isLoading ? (
        <LoadingCards count={6} />
      ) : teams.length === 0 ? (
        <EmptyState
          icon={<Users className="size-5" aria-hidden />}
          title="No teams yet"
          description="Seed the database to create the synthetic Krikbuzz franchises and their squads."
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {teams.map((team) => {
            const losses = Math.max(0, team.matchesPlayed - team.wins);
            return (
              <Link
                key={team.id}
                href={`/teams/${team.slug}`}
                className="group flex h-full flex-col rounded-lg border border-border bg-card p-5 shadow-card transition-all hover:-translate-y-0.5 hover:border-pitch-400/70 hover:shadow-lift focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
              >
                <div className="flex min-w-0 items-start justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <TeamCrest team={team} size="xl" />
                    <div className="min-w-0">
                      <h2 className="text-lg font-bold leading-tight">{team.name}</h2>
                      <p className="mt-0.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                        {team.shortName} · {team.homeVenue ?? 'Venue TBC'}
                      </p>
                    </div>
                  </div>
                </div>

                <p className="mt-3 line-clamp-3 flex-1 text-sm leading-relaxed text-muted-foreground">
                  {team.description}
                </p>

                <dl className="mt-4 grid grid-cols-3 gap-2 rounded-lg border border-border bg-surface px-3 py-2.5 text-center">
                  <div>
                    <dd className="score-num text-xl font-bold">{team.playerCount}</dd>
                    <dt className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Squad</dt>
                  </div>
                  <div>
                    <dd className="score-num text-xl font-bold">{team.matchesPlayed}</dd>
                    <dt className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Played</dt>
                  </div>
                  <div>
                    <dd className="score-num text-xl font-bold text-accent">
                      {team.wins}
                      <span className="text-muted-foreground">–{losses}</span>
                    </dd>
                    <dt className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                      Won–Lost
                    </dt>
                  </div>
                </dl>

                <div className="mt-4 flex items-center justify-between gap-2 text-xs">
                  <span className="truncate text-muted-foreground">
                    {team.captainName ? `Captain: ${team.captainName}` : 'Captain not listed'}
                  </span>
                  <Badge variant="accent" className="shrink-0 gap-1 normal-case">
                    View squad <ArrowRight className="size-3" aria-hidden />
                  </Badge>
                </div>
              </Link>
            );
          })}
        </div>
      )}

      <SimulatedNote />
    </div>
  );
}
