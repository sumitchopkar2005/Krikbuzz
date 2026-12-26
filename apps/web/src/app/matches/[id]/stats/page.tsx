'use client';

import * as React from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { InningsStatsDto, ScorecardBatterDto, ScorecardBowlerDto } from '@krikbuzz/contracts';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/feedback';
import { useMatchContext } from '@/components/match/match-context';
import { errorMessage, apiFetch } from '@/lib/api';
import { useStatsQuery } from '@/lib/api-hooks';
import { cn } from '@/lib/utils';

const TOOLTIP_STYLE: React.CSSProperties = {
  backgroundColor: 'hsl(var(--card))',
  border: '1px solid hsl(var(--border))',
  borderRadius: 8,
  color: 'hsl(var(--card-foreground))',
  fontSize: 12,
  boxShadow: '0 8px 24px -12px rgb(0 0 0 / 0.3)',
};

function StatTile({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-lg border border-border bg-card px-3.5 py-3">
      <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">{label}</p>
      <p className="score-num mt-1.5 text-2xl font-bold">{value}</p>
      {hint ? <p className="mt-0.5 text-[11px] text-muted-foreground">{hint}</p> : null}
    </div>
  );
}

function TopBatters({ batters }: { batters: ScorecardBatterDto[] }) {
  return (
    <Card className="min-w-0">
      <CardHeader className="pb-2">
        <CardTitle>Top batters</CardTitle>
      </CardHeader>
      <CardContent className="px-0 pb-2 sm:px-0">
        {batters.length === 0 ? (
          <p className="px-4 text-sm text-muted-foreground sm:px-5">No batting data yet.</p>
        ) : (
          <div className="table-scroll">
            <table className="kb-table min-w-[380px]">
              <thead>
                <tr>
                  <th scope="col">Batter</th>
                  <th scope="col" className="text-right">
                    R
                  </th>
                  <th scope="col" className="text-right">
                    B
                  </th>
                  <th scope="col" className="text-right">
                    SR
                  </th>
                  <th scope="col" className="hidden text-right sm:table-cell">
                    4s / 6s
                  </th>
                </tr>
              </thead>
              <tbody>
                {batters.map((batter) => (
                  <tr key={batter.playerId}>
                    <td className="font-semibold">{batter.name}</td>
                    <td className="score-num text-right text-base font-bold">{batter.runs}</td>
                    <td className="text-right tabular-nums">{batter.balls}</td>
                    <td className="text-right tabular-nums">{batter.strikeRate.toFixed(2)}</td>
                    <td className="hidden text-right tabular-nums sm:table-cell">
                      {batter.fours} / {batter.sixes}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function TopBowlers({ bowlers }: { bowlers: ScorecardBowlerDto[] }) {
  return (
    <Card className="min-w-0">
      <CardHeader className="pb-2">
        <CardTitle>Top bowlers</CardTitle>
      </CardHeader>
      <CardContent className="px-0 pb-2 sm:px-0">
        {bowlers.length === 0 ? (
          <p className="px-4 text-sm text-muted-foreground sm:px-5">No bowling data yet.</p>
        ) : (
          <div className="table-scroll">
            <table className="kb-table min-w-[360px]">
              <thead>
                <tr>
                  <th scope="col">Bowler</th>
                  <th scope="col" className="text-right">
                    O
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
                </tr>
              </thead>
              <tbody>
                {bowlers.map((bowler) => (
                  <tr key={bowler.playerId}>
                    <td className="font-semibold">{bowler.name}</td>
                    <td className="text-right tabular-nums">{bowler.overs}</td>
                    <td className="text-right tabular-nums">{bowler.runsConceded}</td>
                    <td className="score-num text-right text-base font-bold">{bowler.wickets}</td>
                    <td className="text-right tabular-nums">{bowler.economy.toFixed(2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export default function StatsPage() {
  const { match, isLive } = useMatchContext();
  const matchId = match?.id ?? '';
  const { data: stats, isLoading, isError, error, refetch } = useStatsQuery(matchId, undefined, isLive);
  const [selectedInnings, setSelectedInnings] = React.useState<number | null>(null);
  const [winProb, setWinProb] = React.useState<any>(null);

  React.useEffect(() => {
    if (!matchId) return undefined;
    let cancelled = false;
    const load = () => {
      void apiFetch<any>(`/api/matches/${encodeURIComponent(matchId)}/win-probability`)
        .then((data) => { if (!cancelled) setWinProb(data); })
        .catch(() => undefined);
    };
    load();
    const timer = isLive ? window.setInterval(load, 5000) : undefined;
    return () => { cancelled = true; if (timer) window.clearInterval(timer); };
  }, [matchId, isLive]);

  const teamShortName = React.useCallback(
    (teamId: string) => {
      if (!match) return 'Team';
      if (match.homeTeam.id === teamId) return match.homeTeam.shortName;
      if (match.awayTeam.id === teamId) return match.awayTeam.shortName;
      return 'Team';
    },
    [match],
  );

  const progression = React.useMemo(() => {
    if (!stats) return [];
    const maxOvers = Math.max(0, ...stats.innings.map((innings) => innings.overByOver.length));
    const rows: Array<Record<string, string | number | null>> = [];
    for (let index = 0; index < maxOvers; index += 1) {
      const row: Record<string, string | number | null> = { over: `Ov ${index + 1}` };
      for (const innings of stats.innings) {
        row[`innings${innings.number}`] = innings.overByOver[index]?.cumulativeRuns ?? null;
      }
      rows.push(row);
    }
    return rows;
  }, [stats]);

  if (!match) return null;

  if (isLoading && !stats) {
    return (
      <div className="space-y-4" aria-busy="true" aria-label="Loading statistics">
        <Skeleton className="h-10 w-56" />
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {Array.from({ length: 8 }).map((_, index) => (
            <Skeleton key={index} className="h-20" />
          ))}
        </div>
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <Skeleton className="h-72" />
          <Skeleton className="h-72" />
        </div>
      </div>
    );
  }

  if (isError && !stats) {
    return (
      <ErrorState
        title="We could not load match statistics"
        message={errorMessage(error)}
        onRetry={() => void refetch()}
      />
    );
  }

  if (!stats || stats.innings.length === 0) {
    return (
      <EmptyState
        title="Statistics not available yet"
        description="Charts and leaderboards are built from saved deliveries and appear once the first ball is bowled."
      />
    );
  }

  const activeNumber =
    selectedInnings !== null && stats.innings.some((innings) => innings.number === selectedInnings)
      ? selectedInnings
      : stats.innings[stats.innings.length - 1]!.number;
  const selected: InningsStatsDto =
    stats.innings.find((innings) => innings.number === activeNumber) ?? stats.innings[stats.innings.length - 1]!;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="eyebrow">Match statistics</p>
          <h2 className="mt-1 text-2xl font-bold sm:text-[28px]">Numbers from every delivery</h2>
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
            Every figure and chart below is calculated from saved deliveries for the current cycle. No modelled,
            predicted or win-probability values are shown.
          </p>
        </div>
        {stats.cycleNumber ? <Badge variant="outline">Cycle {stats.cycleNumber}</Badge> : null}
      </div>

      {stats.innings.length > 1 ? (
        <div
          className="no-scrollbar flex gap-1.5 overflow-x-auto pb-0.5"
          role="group"
          aria-label="Select innings for detailed statistics"
        >
          {stats.innings.map((innings) => (
            <button
              key={innings.number}
              type="button"
              onClick={() => setSelectedInnings(innings.number)}
              aria-pressed={innings.number === activeNumber}
              className={cn(
                'inline-flex h-9 shrink-0 items-center gap-2 rounded-md border px-3.5 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                innings.number === activeNumber
                  ? 'border-primary bg-primary text-primary-foreground'
                  : 'border-border bg-card text-muted-foreground hover:bg-secondary hover:text-foreground',
              )}
            >
              <span>{innings.number === 1 ? '1st' : '2nd'} innings</span>
              <span className="tabular-nums opacity-80">
                {teamShortName(innings.battingTeamId)} {innings.totalRuns}/{innings.wickets}
              </span>
            </button>
          ))}
        </div>
      ) : null}

      {winProb?.estimate ? (
        <Card>
          <CardContent className="py-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="eyebrow">Estimated win probability</p>
                <p className="mt-1 text-sm text-muted-foreground">Deterministic estimate from saved match state. Not a guarantee.</p>
              </div>
              <div className="flex items-center gap-4 text-right">
                <div>
                  <p className="score-num text-2xl font-bold">{winProb.estimate.battingTeamProbability}%</p>
                  <p className="text-[11px] text-muted-foreground">Batting side</p>
                </div>
                <div>
                  <p className="score-num text-2xl font-bold">{winProb.estimate.bowlingTeamProbability}%</p>
                  <p className="text-[11px] text-muted-foreground">Bowling side</p>
                </div>
              </div>
            </div>
            <p className="mt-2 text-[11px] text-muted-foreground">Model: {winProb.model}</p>
          </CardContent>
        </Card>
      ) : null}

      <section aria-label={`${teamShortName(selected.battingTeamId)} innings summary`}>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <StatTile
            label="Total runs"
            value={`${selected.totalRuns}/${selected.wickets}`}
            hint={`${selected.overs} overs`}
          />
          <StatTile label="Run rate" value={selected.runRate.toFixed(2)} hint={`${selected.legalBalls} legal balls`} />
          <StatTile
            label="Extras"
            value={String(selected.extras.total)}
            hint={`wd ${selected.extras.wides} · nb ${selected.extras.noBalls} · b ${selected.extras.byes} · lb ${selected.extras.legByes}`}
          />
          <StatTile
            label="Boundaries"
            value={`${selected.boundaryCounts.fours}×4 · ${selected.boundaryCounts.sixes}×6`}
            hint={`${selected.dotBalls} dot balls`}
          />
        </div>
      </section>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card className="min-w-0">
          <CardHeader className="pb-2">
            <CardTitle>Worm chart — cumulative score</CardTitle>
            <p className="text-xs text-muted-foreground">Cumulative runs at the end of each over, by innings.</p>
          </CardHeader>
          <CardContent>
            <div
              className="h-64 w-full min-w-0"
              role="img"
              aria-label="Line chart of cumulative runs per over for each innings"
            >
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={progression} margin={{ top: 8, right: 12, left: -18, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
                  <XAxis
                    dataKey="over"
                    tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 11 }}
                    tickLine={false}
                    axisLine={{ stroke: 'hsl(var(--border))' }}
                    interval="preserveStartEnd"
                  />
                  <YAxis
                    tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 11 }}
                    tickLine={false}
                    axisLine={false}
                    allowDecimals={false}
                  />
                  <Tooltip contentStyle={TOOLTIP_STYLE} />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  {stats.innings.map((innings, index) => (
                    <Line
                      key={innings.number}
                      type="monotone"
                      dataKey={`innings${innings.number}`}
                      name={`${innings.number === 1 ? '1st' : '2nd'} innings · ${teamShortName(innings.battingTeamId)}`}
                      stroke={index === 0 ? 'hsl(var(--chart-1))' : 'hsl(var(--chart-2))'}
                      strokeWidth={2.5}
                      dot={false}
                      connectNulls={false}
                    />
                  ))}
                </LineChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        <Card className="min-w-0">
          <CardHeader className="pb-2">
            <CardTitle>Manhattan chart — runs per over</CardTitle>
            <p className="text-xs text-muted-foreground">
              {teamShortName(selected.battingTeamId)} innings · runs scored in each over (including extras).
            </p>
          </CardHeader>
          <CardContent>
            <div
              className="h-64 w-full min-w-0"
              role="img"
              aria-label={`Bar chart of runs scored per over for ${teamShortName(selected.battingTeamId)}`}
            >
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={selected.overByOver} margin={{ top: 8, right: 12, left: -18, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
                  <XAxis
                    dataKey="over"
                    tickFormatter={(value: number) => `Ov ${value}`}
                    tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 11 }}
                    tickLine={false}
                    axisLine={{ stroke: 'hsl(var(--border))' }}
                    interval="preserveStartEnd"
                  />
                  <YAxis
                    tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 11 }}
                    tickLine={false}
                    axisLine={false}
                    allowDecimals={false}
                  />
                  <Tooltip
                    contentStyle={TOOLTIP_STYLE}
                    labelFormatter={(value) => `Over ${value}`}
                    cursor={{ fill: 'hsl(var(--muted))', opacity: 0.5 }}
                  />
                  <Bar dataKey="runs" name="Runs" fill="hsl(var(--chart-1))" radius={[3, 3, 0, 0]} maxBarSize={26} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <TopBatters batters={selected.topBatters} />
        <TopBowlers bowlers={selected.topBowlers} />
      </div>

      <Card className="min-w-0">
        <CardHeader className="pb-2">
          <CardTitle>{teamShortName(selected.battingTeamId)} innings detail</CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-5 sm:grid-cols-2">
          <div>
            <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Current partnership
            </p>
            {selected.currentPartnership ? (
              <div className="rounded-lg border border-border bg-surface px-3.5 py-3">
                <p className="text-sm font-semibold">
                  {selected.currentPartnership.batter1Name} &amp; {selected.currentPartnership.batter2Name}
                </p>
                <p className="mt-1 text-sm text-muted-foreground">
                  <span className="score-num text-xl font-bold text-foreground">
                    {selected.currentPartnership.runs}
                  </span>{' '}
                  runs from {selected.currentPartnership.balls} balls{' '}
                  {selected.currentPartnership.unbroken ? '(unbroken)' : ''}
                </p>
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">No active partnership for this innings.</p>
            )}
            <p className="mb-2 mt-4 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Extras breakdown
            </p>
            <ul className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-sm">
              <li className="flex justify-between">
                <span className="text-muted-foreground">Wides</span>
                <span className="font-semibold tabular-nums">{selected.extras.wides}</span>
              </li>
              <li className="flex justify-between">
                <span className="text-muted-foreground">No-balls</span>
                <span className="font-semibold tabular-nums">{selected.extras.noBalls}</span>
              </li>
              <li className="flex justify-between">
                <span className="text-muted-foreground">Byes</span>
                <span className="font-semibold tabular-nums">{selected.extras.byes}</span>
              </li>
              <li className="flex justify-between">
                <span className="text-muted-foreground">Leg byes</span>
                <span className="font-semibold tabular-nums">{selected.extras.legByes}</span>
              </li>
              <li className="flex justify-between border-t border-border pt-1.5">
                <span className="font-medium">Total extras</span>
                <span className="font-bold tabular-nums">{selected.extras.total}</span>
              </li>
            </ul>
          </div>
          <div>
            <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">Fall of wickets</p>
            {selected.fallOfWickets.length === 0 ? (
              <p className="text-sm text-muted-foreground">No wickets have fallen in this innings.</p>
            ) : (
              <ol className="space-y-2">
                {selected.fallOfWickets.map((fow) => (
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
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
