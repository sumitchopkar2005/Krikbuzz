'use client';

import * as React from 'react';
import { RefreshCw } from 'lucide-react';
import type { PartnershipDto, ScorecardBatterDto, ScorecardInningsDto } from '@krikbuzz/contracts';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/feedback';
import { TeamCrest } from '@/components/match/team-crest';
import { useMatchContext } from '@/components/match/match-context';
import { errorMessage } from '@/lib/api';
import { useScorecardQuery } from '@/lib/api-hooks';
import { cn, formatDateTime } from '@/lib/utils';

function batterStatusText(batter: ScorecardBatterDto): string {
  if (batter.status === 'NOT_OUT') return 'not out';
  return batter.dismissal?.text ?? 'out';
}

function BattingTable({ innings }: { innings: ScorecardInningsDto }) {
  const batters = innings.batting.filter((batter) => batter.status !== 'YET_TO_BAT');
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle>Batting</CardTitle>
      </CardHeader>
      <CardContent className="px-0 pb-0 sm:px-0 sm:pb-0">
        <div className="table-scroll">
          <table className="kb-table min-w-[420px]">
            <caption className="sr-only">Batting scorecard for {innings.battingTeam.name}</caption>
            <thead>
              <tr>
                <th scope="col">Batter</th>
                <th scope="col" className="text-right">
                  R
                </th>
                <th scope="col" className="text-right">
                  B
                </th>
                <th scope="col" className="hidden text-right sm:table-cell">
                  4s
                </th>
                <th scope="col" className="hidden text-right sm:table-cell">
                  6s
                </th>
                <th scope="col" className="text-right">
                  SR
                </th>
              </tr>
            </thead>
            <tbody>
              {batters.map((batter) => (
                <tr
                  key={batter.playerId}
                  className={cn((batter.isStriker || batter.isNonStriker) && 'bg-accent/[0.045]')}
                >
                  <td>
                    <p className="flex flex-wrap items-center gap-x-1.5 font-semibold leading-tight">
                      <span>{batter.name}</span>
                      {batter.isStriker ? (
                        <span className="text-accent" aria-label="striker">
                          *
                        </span>
                      ) : null}
                      {batter.status === 'NOT_OUT' ? (
                        <Badge variant="accent" className="px-1.5 py-0 text-[10px] normal-case">
                          not out
                        </Badge>
                      ) : null}
                    </p>
                    <p className="mt-0.5 text-xs leading-snug text-muted-foreground">{batterStatusText(batter)}</p>
                  </td>
                  <td className="score-num text-right text-base font-bold">{batter.runs}</td>
                  <td className="text-right tabular-nums">{batter.balls}</td>
                  <td className="hidden text-right tabular-nums sm:table-cell">{batter.fours}</td>
                  <td className="hidden text-right tabular-nums sm:table-cell">{batter.sixes}</td>
                  <td className="text-right tabular-nums">{batter.strikeRate.toFixed(2)}</td>
                </tr>
              ))}
              {batters.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-5 text-center text-sm text-muted-foreground">
                    No batter has faced a ball yet.
                  </td>
                </tr>
              ) : null}
            </tbody>
            <tfoot>
              <tr className="bg-surface">
                <td className="px-3 py-2.5 text-sm font-semibold">
                  Extras
                  <span className="ml-1.5 text-xs font-normal text-muted-foreground">
                    (wd {innings.extras.wides}, nb {innings.extras.noBalls}, b {innings.extras.byes}, lb{' '}
                    {innings.extras.legByes})
                  </span>
                </td>
                <td className="score-num px-3 py-2.5 text-right text-base font-bold">{innings.extras.total}</td>
                <td colSpan={4} />
              </tr>
              <tr className="border-t-2 border-border bg-surface">
                <td className="px-3 py-3 text-sm font-bold">
                  Total
                  <span className="ml-2 text-xs font-medium text-muted-foreground">
                    {innings.wickets} wickets · {innings.overs} overs · RR {innings.runRate.toFixed(2)}
                  </span>
                </td>
                <td className="score-num px-3 py-3 text-right text-lg font-bold">{innings.totalRuns}</td>
                <td colSpan={4} />
              </tr>
            </tfoot>
          </table>
        </div>
      </CardContent>
    </Card>
  );
}

function BowlingTable({ innings }: { innings: ScorecardInningsDto }) {
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle>Bowling</CardTitle>
      </CardHeader>
      <CardContent className="px-0 pb-0 sm:px-0 sm:pb-0">
        <div className="table-scroll">
          <table className="kb-table min-w-[480px]">
            <caption className="sr-only">Bowling figures for {innings.bowlingTeam.name}</caption>
            <thead>
              <tr>
                <th scope="col">Bowler</th>
                <th scope="col" className="text-right">
                  O
                </th>
                <th scope="col" className="text-right">
                  M
                </th>
                <th scope="col" className="text-right">
                  R
                </th>
                <th scope="col" className="text-right">
                  W
                </th>
                <th scope="col" className="text-right">
                  Econ
                </th>
                <th scope="col" className="hidden text-right md:table-cell">
                  Wd
                </th>
                <th scope="col" className="hidden text-right md:table-cell">
                  Nb
                </th>
              </tr>
            </thead>
            <tbody>
              {innings.bowling.map((bowler) => (
                <tr key={bowler.playerId} className={cn(bowler.isBowling && 'bg-accent/[0.045]')}>
                  <td>
                    <p className="flex flex-wrap items-center gap-1.5 font-semibold leading-tight">
                      {bowler.name}
                      {bowler.isBowling ? (
                        <Badge variant="accent" className="px-1.5 py-0 text-[10px] normal-case">
                          bowling
                        </Badge>
                      ) : null}
                    </p>
                  </td>
                  <td className="text-right tabular-nums">{bowler.overs}</td>
                  <td className="text-right tabular-nums">{bowler.maidens}</td>
                  <td className="text-right tabular-nums">{bowler.runsConceded}</td>
                  <td className="score-num text-right text-base font-bold">{bowler.wickets}</td>
                  <td className="text-right tabular-nums">{bowler.economy.toFixed(2)}</td>
                  <td className="hidden text-right tabular-nums md:table-cell">{bowler.wides}</td>
                  <td className="hidden text-right tabular-nums md:table-cell">{bowler.noBalls}</td>
                </tr>
              ))}
              {innings.bowling.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-5 text-center text-sm text-muted-foreground">
                    No deliveries have been bowled yet.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </CardContent>
    </Card>
  );
}

function partnershipLabel(partnership: PartnershipDto): string {
  const n = partnership.wicketNumber;
  const suffix =
    n % 100 >= 11 && n % 100 <= 13 ? 'th' : n % 10 === 1 ? 'st' : n % 10 === 2 ? 'nd' : n % 10 === 3 ? 'rd' : 'th';
  return `${n}${suffix} wicket`;
}

function InningsDetail({ innings, oversPerInnings }: { innings: ScorecardInningsDto; oversPerInnings: number }) {
  return (
    <div className="space-y-4">
      <Card>
        <CardContent className="flex flex-wrap items-center justify-between gap-4 py-4">
          <div className="flex min-w-0 items-center gap-3">
            <TeamCrest team={innings.battingTeam} size="lg" />
            <div className="min-w-0">
              <p className="truncate font-display text-lg font-bold leading-tight">
                {innings.battingTeam.name}{' '}
                <span className="text-sm font-semibold text-muted-foreground">vs {innings.bowlingTeam.shortName}</span>
              </p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Innings {innings.number} · {oversPerInnings} overs ·{' '}
                {innings.status === 'COMPLETED' ? 'innings complete' : 'in progress'}
                {innings.endReason ? ` (${innings.endReason.replaceAll('_', ' ').toLowerCase()})` : ''}
              </p>
            </div>
          </div>
          <div className="text-right">
            <p className="score-num text-4xl font-bold sm:text-5xl">
              {innings.totalRuns}
              <span className="text-muted-foreground">/{innings.wickets}</span>
            </p>
            <p className="mt-1 text-xs tabular-nums text-muted-foreground">
              {innings.overs} overs · RR {innings.runRate.toFixed(2)}
              {innings.target !== null ? ` · target ${innings.target}` : ''}
            </p>
          </div>
        </CardContent>
      </Card>

      <BattingTable innings={innings} />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader className="pb-1">
            <CardTitle>Fall of wickets</CardTitle>
          </CardHeader>
          <CardContent>
            {innings.fallOfWickets.length === 0 ? (
              <p className="py-1 text-sm text-muted-foreground">No wickets have fallen in this innings.</p>
            ) : (
              <ol className="space-y-2 py-1">
                {innings.fallOfWickets.map((fow) => (
                  <li key={fow.wicketNumber} className="flex items-start justify-between gap-3 text-sm">
                    <span className="font-semibold tabular-nums">
                      {fow.runs}/{fow.wicketNumber}
                    </span>
                    <span className="text-right text-xs text-muted-foreground">
                      {fow.batterName} · {fow.batterRuns} ({fow.overs} ov)
                    </span>
                  </li>
                ))}
              </ol>
            )}
            {innings.yetToBat.length > 0 ? (
              <p className="mt-4 border-t border-border pt-3 text-xs text-muted-foreground">
                <span className="font-semibold uppercase tracking-wide">Yet to bat: </span>
                {innings.yetToBat.map((player) => player.name).join(', ')}
              </p>
            ) : null}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-1">
            <CardTitle>Partnerships</CardTitle>
          </CardHeader>
          <CardContent>
            {innings.partnerships.length === 0 ? (
              <p className="py-1 text-sm text-muted-foreground">No partnerships yet.</p>
            ) : (
              <ul className="space-y-2.5 py-1">
                {innings.partnerships.map((partnership) => (
                  <li key={partnership.wicketNumber} className="flex items-start justify-between gap-3 text-sm">
                    <div className="min-w-0">
                      <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                        {partnershipLabel(partnership)}
                      </p>
                      <p className="truncate text-sm">
                        {partnership.batter1Name} &amp; {partnership.batter2Name}
                      </p>
                    </div>
                    <p className="shrink-0 text-right text-sm font-semibold tabular-nums">
                      {partnership.runs}{' '}
                      <span className="font-normal text-muted-foreground">({partnership.balls} balls)</span>
                      {partnership.unbroken ? <span className="ml-1 text-accent">*</span> : null}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      <BowlingTable innings={innings} />
    </div>
  );
}

export default function ScorecardPage() {
  const { match, isLive } = useMatchContext();
  const matchId = match?.id ?? '';
  const { data, isLoading, isError, error, refetch, isFetching, dataUpdatedAt } = useScorecardQuery(
    matchId,
    undefined,
    isLive,
  );
  const [selectedInnings, setSelectedInnings] = React.useState<number | null>(null);

  if (!match) return null;

  if (isLoading && !data) {
    return (
      <div className="space-y-4" aria-busy="true" aria-label="Loading scorecard">
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-72 w-full" />
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <Skeleton className="h-44" />
          <Skeleton className="h-44" />
        </div>
        <Skeleton className="h-56 w-full" />
      </div>
    );
  }

  if (isError && !data) {
    return (
      <ErrorState
        title="We could not load the scorecard"
        message={errorMessage(error)}
        onRetry={() => void refetch()}
      />
    );
  }

  if (!data || data.innings.length === 0) {
    return (
      <EmptyState
        title="Scorecard not available yet"
        description={`This match is ${data?.matchStatus ?? match.status}. The scorecard appears here once the first delivery is bowled.`}
      />
    );
  }

  const activeNumber =
    selectedInnings !== null && data.innings.some((innings) => innings.number === selectedInnings)
      ? selectedInnings
      : data.innings[data.innings.length - 1]!.number;
  const activeInnings =
    data.innings.find((innings) => innings.number === activeNumber) ?? data.innings[data.innings.length - 1]!;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="eyebrow">Scorecard</p>
          <h2 className="mt-1 text-2xl font-bold sm:text-[28px]">{data.title}</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {data.venue} · {data.format} ·{' '}
            {data.resultSummary
              ? data.resultSummary
              : data.cycleNumber
                ? `Cycle ${data.cycleNumber} in progress`
                : 'Live'}
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={() => void refetch()} disabled={isFetching}>
          <RefreshCw className={cn(isFetching && 'animate-spin')} aria-hidden />
          {isFetching ? 'Updating…' : 'Refresh'}
        </Button>
      </div>

      {data.innings.length > 1 ? (
        <div role="tablist" aria-label="Innings" className="no-scrollbar flex gap-1.5 overflow-x-auto pb-0.5">
          {data.innings.map((innings) => {
            const isActive = innings.number === activeInnings.number;
            return (
              <button
                key={innings.number}
                type="button"
                role="tab"
                id={`innings-tab-${innings.number}`}
                aria-selected={isActive}
                aria-controls="innings-panel"
                onClick={() => setSelectedInnings(innings.number)}
                className={cn(
                  'inline-flex h-10 shrink-0 items-center gap-2 rounded-md border px-3.5 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                  isActive
                    ? 'border-primary bg-primary text-primary-foreground'
                    : 'border-border bg-card text-muted-foreground hover:bg-secondary hover:text-foreground',
                )}
              >
                <span>{innings.number === 1 ? '1st' : '2nd'} innings</span>
                <span className={cn('tabular-nums', isActive ? 'text-primary-foreground/80' : 'text-muted-foreground')}>
                  {innings.battingTeam.shortName} {innings.totalRuns}/{innings.wickets} ({innings.overs})
                </span>
              </button>
            );
          })}
        </div>
      ) : null}

      <div id="innings-panel" role="tabpanel" aria-labelledby={`innings-tab-${activeInnings.number}`}>
        <InningsDetail innings={activeInnings} oversPerInnings={match.oversPerInnings} />
      </div>

      <p className="text-xs text-muted-foreground">
        All figures are derived from saved deliveries for this cycle and refresh automatically while the match is live.
        {dataUpdatedAt ? ` Last updated ${formatDateTime(new Date(dataUpdatedAt).toISOString())}.` : ''}
      </p>
    </div>
  );
}
