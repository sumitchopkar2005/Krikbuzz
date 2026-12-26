'use client';

import Link from 'next/link';
import { ArrowRight, CalendarClock, CheckCircle2 } from 'lucide-react';
import type { MatchListItemDto } from '@krikbuzz/contracts';
import { FeaturedLivePanel } from '@/components/home/featured-live-panel';
import { MatchCard } from '@/components/match/match-card';
import { EmptyState, ErrorState, LoadingCards } from '@/components/ui/feedback';
import { SimulatedNote } from '@/components/match/simulated-note';
import { useMatchesQuery } from '@/lib/api-hooks';
import { errorMessage } from '@/lib/api';

function SectionHeading({
  id,
  title,
  description,
  href,
  linkLabel,
}: {
  id: string;
  title: string;
  description?: string;
  href?: string;
  linkLabel?: string;
}) {
  return (
    <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
      <div>
        <h2 id={id} className="text-2xl font-bold sm:text-[28px]">
          {title}
        </h2>
        {description ? <p className="mt-1 text-sm text-muted-foreground">{description}</p> : null}
      </div>
      {href ? (
        <Link href={href} className="inline-flex items-center gap-1 text-sm font-semibold text-accent hover:underline">
          {linkLabel ?? 'View all'} <ArrowRight className="size-4" aria-hidden />
        </Link>
      ) : null}
    </div>
  );
}

export default function HomePage() {
  const { data, isLoading, isError, error, refetch } = useMatchesQuery({ status: 'all', limit: 60 });
  const matches = data?.matches ?? [];
  const live = matches.filter((match) => match.status === 'live' || match.status === 'innings_break');
  const upcoming = matches.filter((match) => match.status === 'upcoming');
  const completed = matches.filter((match) => match.status === 'completed' || match.status === 'abandoned');

  return (
    <div className="page-container space-y-10 py-6 sm:py-8">
      <FeaturedLivePanel />

      {isError && !data ? (
        <ErrorState
          title="Match data is unavailable"
          message={`We could not reach the Krikbuzz API. ${errorMessage(error)}`}
          onRetry={() => void refetch()}
        />
      ) : (
        <>
          <section aria-labelledby="live-heading">
            <SectionHeading
              id="live-heading"
              title="Live now"
              description="Scores refresh automatically while matches are in progress."
              href="/matches?status=live"
              linkLabel="All live"
            />
            {isLoading ? (
              <LoadingCards count={1} className="lg:grid-cols-2" />
            ) : live.length === 0 ? (
              <EmptyState
                title="No live matches at this moment"
                description="The demo match starts a new cycle automatically after each result, so check back in a moment."
                action={
                  <Link href="/matches" className="text-sm font-semibold text-accent hover:underline">
                    Browse all matches
                  </Link>
                }
              />
            ) : (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {live.map((match) => (
                  <MatchCard key={match.id} match={match} />
                ))}
              </div>
            )}
          </section>

          <section aria-labelledby="upcoming-heading">
            <SectionHeading
              id="upcoming-heading"
              title="Upcoming fixtures"
              description="Scheduled simulated T20 fixtures."
              href="/matches?status=upcoming"
              linkLabel="All fixtures"
            />
            {isLoading ? (
              <LoadingCards count={3} />
            ) : upcoming.length === 0 ? (
              <EmptyState
                title="No upcoming fixtures"
                description="New fixtures will appear here once they are scheduled."
                icon={<CalendarClock className="size-5" aria-hidden />}
              />
            ) : (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {upcoming.slice(0, 4).map((match) => (
                  <MatchCard key={match.id} match={match} />
                ))}
              </div>
            )}
          </section>

          <section aria-labelledby="results-heading">
            <SectionHeading
              id="results-heading"
              title="Recent results"
              description="Completed simulated fixtures with engine-generated results."
              href="/matches?status=completed"
              linkLabel="All results"
            />
            {isLoading ? (
              <LoadingCards count={3} />
            ) : completed.length === 0 ? (
              <EmptyState
                title="No completed matches yet"
                description="Results appear here as soon as a simulated match finishes."
                icon={<CheckCircle2 className="size-5" aria-hidden />}
              />
            ) : (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {completed.slice(0, 6).map((match: MatchListItemDto) => (
                  <MatchCard key={match.id} match={match} />
                ))}
              </div>
            )}
          </section>
        </>
      )}

      <SimulatedNote />
    </div>
  );
}
