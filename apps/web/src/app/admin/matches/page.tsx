'use client';

import Link from 'next/link';
import { ExternalLink, RefreshCw } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/feedback';
import { StatusBadge } from '@/components/match/status-badge';
import { AdminPageHeader } from '@/components/admin/admin-ui';
import { errorMessage } from '@/lib/api';
import { useMatchesQuery } from '@/lib/api-hooks';
import { cn, formatDateTime, relativeSeconds } from '@/lib/utils';
import { useNow } from '@/lib/live-feed';

export default function AdminMatchesPage() {
  const { data, isLoading, isError, error, refetch, isFetching } = useMatchesQuery({ status: 'all', limit: 100 });
  const now = useNow(5000);
  const matches = data?.matches ?? [];

  return (
    <div>
      <AdminPageHeader
        title="Matches"
        description="Every match in the database with its current cycle, replay sequence and delivery activity. Simulated fixtures and the always-live demo match."
        actions={
          <Button variant="outline" size="sm" onClick={() => void refetch()} disabled={isFetching}>
            <RefreshCw className={cn(isFetching && 'animate-spin')} aria-hidden />
            {isFetching ? 'Refreshing…' : 'Refresh'}
          </Button>
        }
      />

      {isError && !data ? (
        <ErrorState title="We could not load matches" message={errorMessage(error)} onRetry={() => void refetch()} />
      ) : isLoading ? (
        <Skeleton className="h-72 w-full" />
      ) : matches.length === 0 ? (
        <EmptyState
          title="No matches in the database"
          description="Seed the database to create the demo match and simulated fixtures."
        />
      ) : (
        <Card>
          <CardContent className="px-0 pb-0 sm:px-0 sm:pb-0">
            <div className="table-scroll">
              <table className="kb-table min-w-[860px]">
                <caption className="sr-only">All matches</caption>
                <thead>
                  <tr>
                    <th scope="col">Match</th>
                    <th scope="col">Status</th>
                    <th scope="col">Cycle</th>
                    <th scope="col" className="text-right">
                      Last seq
                    </th>
                    <th scope="col">Last delivery</th>
                    <th scope="col">Scheduled (UTC)</th>
                    <th scope="col" className="text-right">
                      Open
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {matches.map((match) => (
                    <tr key={match.id}>
                      <td>
                        <p className="font-semibold leading-snug">{match.title}</p>
                        <p className="text-[11px] text-muted-foreground">
                          <span className="font-mono">{match.id}</span> · {match.venue} · {match.format}
                        </p>
                      </td>
                      <td>
                        <StatusBadge status={match.status} />
                      </td>
                      <td>
                        {match.currentCycle ? (
                          <span className="text-sm">
                            #{match.currentCycle.cycleNumber}{' '}
                            <Badge variant="muted" className="ml-1 normal-case">
                              {match.currentCycle.status.toLowerCase()}
                            </Badge>
                          </span>
                        ) : (
                          <span className="text-muted-foreground">—</span>
                        )}
                      </td>
                      <td className="text-right tabular-nums">{match.live?.lastSeq ?? '—'}</td>
                      <td className="text-xs text-muted-foreground">
                        {match.live?.lastBallAt ? relativeSeconds(match.live.lastBallAt, now) : '—'}
                      </td>
                      <td className="text-xs text-muted-foreground">{formatDateTime(match.scheduledStart)}</td>
                      <td className="text-right">
                        <Button asChild variant="ghost" size="sm">
                          <Link href={`/matches/${match.id}`} aria-label={`Open match centre for ${match.title}`}>
                            Match centre <ExternalLink aria-hidden />
                          </Link>
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
