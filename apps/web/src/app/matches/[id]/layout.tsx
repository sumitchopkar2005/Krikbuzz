'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { MatchFeedProvider } from '@/components/match/match-context';
import { MatchHeader } from '@/components/match/match-header';
import { MatchTabs } from '@/components/match/match-tabs';
import { ErrorState, Skeleton } from '@/components/ui/feedback';
import { ApiError, errorMessage } from '@/lib/api';
import { useMatchFeed } from '@/lib/live-feed';

export default function MatchCentreLayout({ children }: { children: React.ReactNode }) {
  const params = useParams<{ id: string }>();
  const matchId = typeof params.id === 'string' ? decodeURIComponent(params.id) : '';
  const feed = useMatchFeed(matchId);

  const backLink = (
    <Link
      href="/matches"
      className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
    >
      <ArrowLeft className="size-4" aria-hidden /> All matches
    </Link>
  );

  if (feed.isLoading && !feed.match) {
    return (
      <div className="page-container py-5 sm:py-7">
        {backLink}
        <div
          className="mt-4 rounded-xl border border-border bg-card p-6 shadow-card"
          aria-busy="true"
          aria-label="Loading match"
        >
          <div className="flex items-center justify-between">
            <Skeleton className="h-6 w-40" />
            <Skeleton className="h-6 w-16" />
          </div>
          <Skeleton className="mt-5 h-7 w-2/3 max-w-md" />
          <div className="mt-6 grid grid-cols-3 items-center gap-4">
            <div className="flex items-center gap-3">
              <Skeleton className="size-14 rounded-full sm:size-20" />
              <Skeleton className="h-5 w-24 sm:w-36" />
            </div>
            <Skeleton className="mx-auto h-14 w-24" />
            <div className="flex flex-row-reverse items-center gap-3">
              <Skeleton className="size-14 rounded-full sm:size-20" />
              <Skeleton className="h-5 w-24 sm:w-36" />
            </div>
          </div>
          <Skeleton className="mt-6 h-11 w-full" />
        </div>
        <div className="mt-4 flex gap-2">
          {[0, 1, 2, 3, 4].map((tab) => (
            <Skeleton key={tab} className="h-9 w-24" />
          ))}
        </div>
        <div className="mt-6 grid gap-4 lg:grid-cols-3">
          <Skeleton className="h-56 lg:col-span-2" />
          <Skeleton className="h-56" />
        </div>
      </div>
    );
  }

  if (!feed.match) {
    const notFound = feed.error instanceof ApiError && feed.error.status === 404;
    return (
      <div className="page-container py-8">
        {backLink}
        <ErrorState
          className="mt-6"
          title={notFound ? 'Match not found' : 'We could not load this match'}
          message={
            notFound
              ? `No match exists with the id "${matchId}". It may have been removed, or the link is incorrect.`
              : `The Krikbuzz API did not respond with match data. ${errorMessage(feed.error)}`
          }
          onRetry={notFound ? undefined : feed.refetch}
        />
        {notFound ? (
          <p className="mt-4 text-center text-sm">
            <Link href="/matches" className="font-semibold text-accent hover:underline">
              Browse all matches
            </Link>
          </p>
        ) : null}
      </div>
    );
  }

  return (
    <MatchFeedProvider value={feed}>
      <div className="page-container py-5 sm:py-7">
        {backLink}
        <div className="mt-4">
          <MatchHeader feed={feed} />
        </div>
        <MatchTabs matchId={feed.match.id} />
        <div className="mt-6">{children}</div>
      </div>
    </MatchFeedProvider>
  );
}
