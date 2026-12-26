'use client';

import Link from 'next/link';
import { CalendarClock, MapPin, Users } from 'lucide-react';
import type { PlayerDto, TeamDto } from '@krikbuzz/contracts';
import { MATCH_STATUS_LABELS, ROLE_LABELS } from '@krikbuzz/shared';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { TeamCrest } from '@/components/match/team-crest';
import { useMatchContext } from '@/components/match/match-context';
import { SimulatedNote } from '@/components/match/simulated-note';
import { formatDateTime } from '@/lib/utils';

function SquadCard({ team, players, hasStarted }: { team: TeamDto; players: PlayerDto[]; hasStarted: boolean }) {
  return (
    <Card className="min-w-0">
      <CardHeader className="border-b border-border pb-3">
        <div className="flex min-w-0 items-center gap-3">
          <TeamCrest team={team} size="lg" />
          <div className="min-w-0">
            <CardTitle className="truncate">{team.name}</CardTitle>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {hasStarted ? 'Playing XI' : 'Squad'} · {players.length} players
              {team.homeVenue ? ` · Home: ${team.homeVenue}` : ''}
            </p>
          </div>
        </div>
      </CardHeader>
      <CardContent className="pt-3">
        {players.length === 0 ? (
          <p className="py-3 text-sm text-muted-foreground">No players are listed for this squad.</p>
        ) : (
          <ul className="divide-y divide-border">
            {players.map((player) => (
              <li key={player.id} className="flex items-center gap-3 py-2.5">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-secondary font-display text-sm font-bold tabular-nums text-secondary-foreground">
                  {player.jerseyNumber}
                </span>
                <div className="min-w-0 flex-1">
                  <Link
                    href={`/players/${player.id}`}
                    className="block truncate text-sm font-semibold hover:text-accent hover:underline"
                  >
                    {player.fullName}
                  </Link>
                  <p className="truncate text-[11px] text-muted-foreground">
                    {ROLE_LABELS[player.role]} · {player.battingStyle}
                    {player.bowlingStyle ? ` · ${player.bowlingStyle}` : ''}
                  </p>
                </div>
                <Badge variant="outline" className="hidden shrink-0 sm:inline-flex">
                  {ROLE_LABELS[player.role]}
                </Badge>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

export default function MatchInfoPage() {
  const { match } = useMatchContext();
  if (!match) return null;

  const hasStarted = match.status !== 'upcoming';
  const details: Array<{ label: string; value: React.ReactNode }> = [
    { label: 'Match ID', value: <span className="font-mono text-xs">{match.id}</span> },
    {
      label: 'Format',
      value: `${match.format} · ${match.oversPerInnings} overs per side · max ${match.maxOversPerBowler} overs per bowler`,
    },
    { label: 'Venue', value: match.venue },
    { label: 'Scheduled start', value: formatDateTime(match.scheduledStart) },
    { label: 'Status', value: MATCH_STATUS_LABELS[match.status] },
    {
      label: 'Toss',
      value: match.toss ? match.toss.text : hasStarted ? 'Not recorded' : 'Not yet taken',
    },
    {
      label: 'Current cycle',
      value: match.currentCycle
        ? `Cycle ${match.currentCycle.cycleNumber} · ${match.currentCycle.status.toLowerCase()} · started ${formatDateTime(match.currentCycle.startedAt)}`
        : 'No cycle has started',
    },
    { label: 'Target', value: match.target !== null ? String(match.target) : '—' },
    {
      label: 'Result',
      value: match.result?.summary ?? (match.status === 'completed' ? 'No result recorded' : 'Not decided'),
    },
    { label: 'Deliveries saved', value: `${match.lastSeq} in this match's replay stream` },
  ];

  return (
    <div className="space-y-5">
      <div>
        <p className="eyebrow">Match information</p>
        <h2 className="mt-1 text-2xl font-bold sm:text-[28px]">Fixture, toss and squads</h2>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle>Match details</CardTitle>
          </CardHeader>
          <CardContent>
            <dl className="divide-y divide-border">
              {details.map((detail) => (
                <div key={detail.label} className="grid grid-cols-[7.5rem_1fr] gap-3 py-2.5 text-sm">
                  <dt className="text-muted-foreground">{detail.label}</dt>
                  <dd className="min-w-0 break-words font-medium">{detail.value}</dd>
                </div>
              ))}
            </dl>
          </CardContent>
        </Card>

        <div className="space-y-4">
          <Card className="overflow-hidden">
            <div className="pitch-pattern bg-navy-900 p-5 text-slate-100">
              <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-slate-400">Fixture</p>
              <div className="mt-3 flex items-center justify-between gap-4">
                <div className="flex min-w-0 flex-col items-center gap-2 text-center">
                  <TeamCrest team={match.homeTeam} size="lg" className="bg-navy-800 ring-white/15" />
                  <p className="text-sm font-semibold leading-tight text-white">{match.homeTeam.name}</p>
                </div>
                <span className="font-display text-xl font-bold text-slate-400">vs</span>
                <div className="flex min-w-0 flex-col items-center gap-2 text-center">
                  <TeamCrest team={match.awayTeam} size="lg" className="bg-navy-800 ring-white/15" />
                  <p className="text-sm font-semibold leading-tight text-white">{match.awayTeam.name}</p>
                </div>
              </div>
              <div className="mt-4 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-xs text-slate-300">
                <span className="inline-flex items-center gap-1.5">
                  <MapPin className="size-3.5" aria-hidden /> {match.venue}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CalendarClock className="size-3.5" aria-hidden /> {formatDateTime(match.scheduledStart)}
                </span>
              </div>
            </div>
          </Card>
          <SimulatedNote />
        </div>
      </div>

      <div>
        <h3 className="mb-3 flex items-center gap-2 text-lg font-bold">
          <Users className="size-5 text-accent" aria-hidden />
          {hasStarted ? 'Playing XIs' : 'Squads'}
        </h3>
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <SquadCard team={match.homeTeam} players={match.squads.home} hasStarted={hasStarted} />
          <SquadCard team={match.awayTeam} players={match.squads.away} hasStarted={hasStarted} />
        </div>
      </div>
    </div>
  );
}
