'use client';

import * as React from 'react';
import { ChevronDown, MessageSquareText, RefreshCw } from 'lucide-react';
import type { CommentaryItemDto, CommentaryResponseDto } from '@krikbuzz/contracts';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/feedback';
import { BallBadge } from '@/components/match/ball-badge';
import { useMatchContext } from '@/components/match/match-context';
import { apiFetch, errorMessage } from '@/lib/api';
import { buildQuery, useCommentaryQuery } from '@/lib/api-hooks';
import { cn, formatClock } from '@/lib/utils';

type FilterValue = 'all' | 'wickets' | 'boundaries' | 'extras';
type InningsValue = 'all' | '1' | '2';

const FILTERS: Array<{ value: FilterValue; label: string }> = [
  { value: 'all', label: 'All deliveries' },
  { value: 'wickets', label: 'Wickets' },
  { value: 'boundaries', label: 'Boundaries' },
  { value: 'extras', label: 'Extras' },
];

const PAGE_SIZE = 30;

interface InningsGroup {
  innings: number;
  overs: Array<{ over: number; items: CommentaryItemDto[] }>;
}

function groupItems(items: CommentaryItemDto[]): InningsGroup[] {
  const groups: InningsGroup[] = [];
  for (const item of items) {
    let inningsGroup = groups[groups.length - 1];
    if (!inningsGroup || inningsGroup.innings !== item.innings) {
      inningsGroup = { innings: item.innings, overs: [] };
      groups.push(inningsGroup);
    }
    let overGroup = inningsGroup.overs[inningsGroup.overs.length - 1];
    if (!overGroup || overGroup.over !== item.over) {
      overGroup = { over: item.over, items: [] };
      inningsGroup.overs.push(overGroup);
    }
    overGroup.items.push(item);
  }
  return groups;
}

export default function CommentaryPage() {
  const { match, isLive, lastBall } = useMatchContext();
  const matchId = match?.id ?? '';

  const [summaries, setSummaries] = React.useState<Array<{ innings: number; highlights: string[]; source?: string }>>([]);
  React.useEffect(() => {
    if (!matchId) return undefined;
    let cancelled = false;
    const load = () => {
      void apiFetch<{ summaries: Array<{ innings: number; highlights: string[]; source?: string }> }>(`/api/matches/${encodeURIComponent(matchId)}/summary`)
        .then((data) => { if (!cancelled) setSummaries(data.summaries ?? []); })
        .catch(() => undefined);
    };
    load();
    const timer = isLive ? window.setInterval(load, 6000) : undefined;
    return () => { cancelled = true; if (timer) window.clearInterval(timer); };
  }, [matchId, isLive]);

  const [filter, setFilter] = React.useState<FilterValue>('all');
  const [inningsValue, setInningsValue] = React.useState<InningsValue>('all');
  const inningsNumber = inningsValue === 'all' ? undefined : (Number(inningsValue) as 1 | 2);

  const latest = useCommentaryQuery(matchId, {
    filter,
    innings: inningsNumber,
    limit: PAGE_SIZE,
    live: isLive,
  });

  const [older, setOlder] = React.useState<CommentaryItemDto[]>([]);
  const [olderCursor, setOlderCursor] = React.useState<number | null>(null);
  const [olderHasMore, setOlderHasMore] = React.useState(false);
  const [loadingOlder, setLoadingOlder] = React.useState(false);
  const [olderError, setOlderError] = React.useState<string | null>(null);

  React.useEffect(() => {
    setOlder([]);
    setOlderCursor(null);
    setOlderHasMore(false);
    setOlderError(null);
  }, [filter, inningsNumber, matchId]);

  const latestItems = latest.data?.items;

  const items = React.useMemo(() => {
    const bySeq = new Map<number, CommentaryItemDto>();
    for (const item of older) bySeq.set(item.seq, item);
    for (const item of latestItems ?? []) bySeq.set(item.seq, item);
    return [...bySeq.values()].sort((a, b) => b.seq - a.seq);
  }, [older, latestItems]);

  const groups = React.useMemo(() => groupItems(items), [items]);

  const hasMore = older.length === 0 ? Boolean(latest.data?.hasMore) : olderHasMore;
  const nextCursor = older.length === 0 ? (latest.data?.nextBeforeSeq ?? null) : olderCursor;

  const loadOlder = async () => {
    if (!nextCursor || loadingOlder) return;
    setLoadingOlder(true);
    setOlderError(null);
    try {
      const page = await apiFetch<CommentaryResponseDto>(
        `/api/matches/${encodeURIComponent(matchId)}/commentary${buildQuery({
          filter,
          innings: inningsNumber,
          limit: PAGE_SIZE,
          beforeSeq: nextCursor,
        })}`,
      );
      setOlder((previous) => {
        const seen = new Set(previous.map((item) => item.seq));
        return [...previous, ...page.items.filter((item) => !seen.has(item.seq))];
      });
      setOlderCursor(page.nextBeforeSeq);
      setOlderHasMore(page.hasMore);
    } catch (error) {
      setOlderError(errorMessage(error));
    } finally {
      setLoadingOlder(false);
    }
  };

  if (!match) return null;

  const showInningsFilter = match.status !== 'upcoming';
  const latestSeq = items[0]?.seq ?? null;
  const teamNameFor = (inningsNumberValue: number): string => {
    const summary = match.innings.find((entry) => entry.number === inningsNumberValue);
    const team = [match.homeTeam, match.awayTeam].find((entry) => entry.id === summary?.battingTeamId);
    return team?.shortName ?? 'Batting side';
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="eyebrow">Ball-by-ball commentary</p>
          <h2 className="mt-1 text-2xl font-bold sm:text-[28px]">Every delivery, in order</h2>
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
            Commentary is generated from each saved delivery. AI commentary is shown when available and deterministic
            commentary is used while AI generation is pending. The page refreshes automatically while the match is live.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={() => void latest.refetch()} disabled={latest.isFetching}>
          <RefreshCw className={cn(latest.isFetching && 'animate-spin')} aria-hidden />
          {latest.isFetching ? 'Updating…' : 'Refresh'}
        </Button>
      </div>

      {summaries.length > 0 ? (
        <div className="space-y-2">
          {summaries.map((s) => (
            <Card key={s.innings}>
              <CardHeader className="pb-1"><CardTitle>{s.source === 'ai' ? 'AI-assisted' : 'Recorded'} innings summary — {s.innings === 1 ? '1st' : '2nd'} innings</CardTitle></CardHeader>
              <CardContent>
                <ul className="list-disc space-y-1 pl-5 text-sm">
                  {s.highlights.map((h, i) => <li key={i}>{h}</li>)}
                </ul>
              </CardContent>
            </Card>
          ))}
        </div>
      ) : null}

      <div className="card-surface flex flex-col gap-3 p-3.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="no-scrollbar flex gap-1.5 overflow-x-auto" role="group" aria-label="Filter commentary">
          {FILTERS.map((option) => (
            <button
              key={option.value}
              type="button"
              onClick={() => setFilter(option.value)}
              aria-pressed={filter === option.value}
              className={cn(
                'inline-flex h-8 shrink-0 items-center rounded-full border px-3 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                filter === option.value
                  ? 'border-primary bg-primary text-primary-foreground'
                  : 'border-border bg-card text-muted-foreground hover:bg-secondary hover:text-foreground',
              )}
            >
              {option.label}
            </button>
          ))}
        </div>
        {showInningsFilter ? (
          <div className="no-scrollbar flex gap-1.5 overflow-x-auto" role="group" aria-label="Filter by innings">
            {(
              [
                { value: 'all', label: 'All innings' },
                { value: '1', label: '1st innings' },
                { value: '2', label: '2nd innings' },
              ] as Array<{ value: InningsValue; label: string }>
            ).map((option) => (
              <button
                key={option.value}
                type="button"
                onClick={() => setInningsValue(option.value)}
                aria-pressed={inningsValue === option.value}
                className={cn(
                  'inline-flex h-8 shrink-0 items-center rounded-full border px-3 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                  inningsValue === option.value
                    ? 'border-accent bg-accent text-accent-foreground'
                    : 'border-border bg-card text-muted-foreground hover:bg-secondary hover:text-foreground',
                )}
              >
                {option.label}
              </button>
            ))}
          </div>
        ) : null}
      </div>

      {latest.isLoading && !latest.data ? (
        <div className="card-surface divide-y divide-border" aria-busy="true" aria-label="Loading commentary">
          {Array.from({ length: 8 }).map((_, index) => (
            <div key={index} className="flex items-center gap-3 p-4">
              <Skeleton className="size-8 shrink-0 rounded-full" />
              <div className="flex-1 space-y-1.5">
                <Skeleton className="h-4 w-11/12" />
                <Skeleton className="h-3 w-32" />
              </div>
              <Skeleton className="h-6 w-12" />
            </div>
          ))}
        </div>
      ) : latest.isError && !latest.data ? (
        <ErrorState
          title="We could not load commentary"
          message={errorMessage(latest.error)}
          onRetry={() => void latest.refetch()}
        />
      ) : match.status === 'upcoming' ? (
        <EmptyState
          icon={<MessageSquareText className="size-5" aria-hidden />}
          title="Commentary starts with the first delivery"
          description="This fixture has not started yet. Ball-by-ball commentary appears here once the match is under way."
        />
      ) : items.length === 0 ? (
        <EmptyState
          icon={<MessageSquareText className="size-5" aria-hidden />}
          title="No deliveries match these filters"
          description={
            filter !== 'all' || inningsValue !== 'all'
              ? 'Try “All deliveries” or “All innings” to see the complete timeline.'
              : 'No deliveries have been bowled in this cycle yet.'
          }
          action={
            filter !== 'all' || inningsValue !== 'all' ? (
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setFilter('all');
                  setInningsValue('all');
                }}
              >
                Clear filters
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div className="space-y-5">
          {groups.map((inningsGroup) => (
            <section key={inningsGroup.innings} aria-label={`Innings ${inningsGroup.innings}`}>
              <div className="mb-2 flex items-center gap-2">
                <h3 className="font-display text-lg font-bold">
                  Innings {inningsGroup.innings}
                  <span className="ml-2 text-sm font-semibold text-muted-foreground">
                    {teamNameFor(inningsGroup.innings)} batting
                  </span>
                </h3>
              </div>
              <div className="card-surface overflow-hidden">
                {inningsGroup.overs.map((overGroup, overIndex) => (
                  <div key={`${inningsGroup.innings}-${overGroup.over}`}>
                    <div className="flex items-center justify-between border-b border-border bg-surface px-4 py-2">
                      <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted-foreground">
                        Over {overGroup.over}
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        {overGroup.items.length} {overGroup.items.length === 1 ? 'delivery' : 'deliveries'} shown
                      </p>
                    </div>
                    <ul
                      className={cn(
                        'divide-y divide-border',
                        overIndex === inningsGroup.overs.length - 1 && 'border-b-0',
                      )}
                    >
                      {overGroup.items.map((item) => {
                        const isLatest = item.seq === latestSeq;
                        const isNewBall = lastBall?.seq === item.seq;
                        return (
                          <li
                            key={item.id}
                            className={cn(
                              'relative flex items-start gap-3 px-3.5 py-3 sm:gap-4 sm:px-4',
                              isLatest && 'bg-accent/[0.055]',
                              item.isWicket && 'bg-live/[0.05]',
                              isNewBall && 'motion-safe:animate-kb-rise',
                            )}
                          >
                            {isLatest ? (
                              <span className="absolute inset-y-0 left-0 w-[3px] bg-accent" aria-hidden />
                            ) : null}
                            <div className="flex w-11 shrink-0 flex-col items-center gap-1 pt-0.5">
                              <BallBadge eventType={item.eventType} size="md" />
                              <span className="text-[10px] font-semibold tabular-nums text-muted-foreground">
                                O{item.over} B{item.ballInOver}
                              </span>
                            </div>
                            <div className="min-w-0 flex-1">
                              <p
                                className={cn(
                                  'text-sm leading-relaxed',
                                  item.isWicket ? 'font-semibold text-foreground' : 'text-foreground/90',
                                )}
                              >
                                {item.text}
                              </p>
                              <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-muted-foreground">
                                <span className="font-medium">{item.source === 'ai' ? 'AI commentary' : item.source === 'fallback' ? 'Scorebook' : 'Awaiting commentary'}</span>
                                {isLatest ? (
                                  <Badge variant="accent" className="px-1.5 py-0 text-[10px]">
                                    Latest
                                  </Badge>
                                ) : null}
                                {item.isWicket ? (
                                  <Badge variant="live" className="px-1.5 py-0 text-[10px]">
                                    Wicket
                                  </Badge>
                                ) : null}
                                {item.isExtra ? (
                                  <Badge variant="warning" className="px-1.5 py-0 text-[10px]">
                                    Extra
                                  </Badge>
                                ) : null}
                                <span className="tabular-nums">seq #{item.seq}</span>
                                <span aria-hidden>·</span>
                                <span>
                                  {item.batterName} off {item.bowlerName}
                                </span>
                                <span aria-hidden>·</span>
                                <span className="tabular-nums">{formatClock(item.timestamp)}</span>
                              </div>
                            </div>
                            <div className="shrink-0 text-right">
                              <p className="score-num text-lg font-bold tabular-nums">
                                {item.score.runs}
                                <span className="text-muted-foreground">/{item.score.wickets}</span>
                              </p>
                              <p className="text-[10px] tabular-nums text-muted-foreground">{item.score.overs} ov</p>
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                ))}
              </div>
            </section>
          ))}

          {olderError ? (
            <p className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
              Could not load older deliveries. {olderError}
            </p>
          ) : null}

          <div className="flex justify-center pb-2">
            {hasMore ? (
              <Button variant="outline" onClick={() => void loadOlder()} disabled={loadingOlder}>
                <ChevronDown aria-hidden />
                {loadingOlder ? 'Loading older deliveries…' : 'Load older deliveries'}
              </Button>
            ) : (
              <p className="text-xs text-muted-foreground">You have reached the first delivery of this cycle.</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
