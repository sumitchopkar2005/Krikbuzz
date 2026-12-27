'use client';

import * as React from 'react';
import { apiFetch } from '@/lib/api';
import type { MatchListItemDto, TeamDto } from '@krikbuzz/contracts';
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

      <Fixtures matches={matches} refresh={() => void refetch()} />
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

function Fixtures({matches,refresh}:{matches:MatchListItemDto[];refresh:()=>void}) {
  const [teams,setTeams] = React.useState<TeamDto[]>([]);
  const [id,choose] = React.useState('');
  const [notice,setNotice] = React.useState('');
  const [busy,setBusy] = React.useState(false);
  const match = matches.find(m=>m.id===id);
  React.useEffect(()=>{void apiFetch<{teams:TeamDto[]}>('/api/admin/teams').then(data=>setTeams(data.teams)).catch(e=>setNotice(errorMessage(e)));},[]);
  async function save(data:unknown,step=false) {
    setBusy(true);
    try {
      const path = step ? '/api/matches/'+encodeURIComponent(id)+'/simulate' : '/api/admin/matches'+(id?'/'+encodeURIComponent(id):'');
      await apiFetch(path,{method:step||!id?'POST':'PATCH',body:data});
      setNotice(step?'Delivery committed.':'Fixture saved.');
      if(!step) choose('');
      refresh();
    } catch(e){setNotice(errorMessage(e));} finally {setBusy(false);}
  }
  const field='mt-1 block w-full rounded-md border border-border bg-card p-2';
  const start=match?new Date(match.scheduledStart):null;
  return <details className="mb-5 rounded-xl border border-border bg-card p-4 text-sm">
    <summary className="cursor-pointer font-semibold">Schedule or manage a T20 fixture</summary>
    <select aria-label="Select fixture" className={field} value={id} onChange={e=>{choose(e.target.value);setNotice('');}}>
      <option value="">Create a fixture</option>
      {matches.filter(m=>m.id!=='demo' && ['upcoming','live','innings_break'].includes(m.status)).map(m=><option value={m.id} key={m.id}>{m.title}</option>)}
    </select>
    {(!id || match?.status==='upcoming') && <form key={id} className="mt-3 grid gap-3 sm:grid-cols-2" onSubmit={e=>{
      e.preventDefault();
      const data=Object.fromEntries(new FormData(e.currentTarget));
      void save({...data,scheduledStart:new Date(String(data.scheduledStart)).toISOString()});
    }}>
      <label>Title<input required minLength={3} maxLength={120} className={field} name="title" defaultValue={match?.title}/></label>
      <label>Venue<input required className={field} name="venue" defaultValue={match?.venue}/></label>
      {(['homeTeam','awayTeam'] as const).map(side=><label key={side}>{side==='homeTeam'?'Home':'Away'}
        <select required name={side+'Id'} defaultValue={match?.[side].id ?? ''} className={field}>
          <option value="">Choose team</option>{teams.map(t=><option key={t.id} value={t.id}>{t.name}</option>)}
        </select></label>)}
      <label>Local start<input required type="datetime-local" name="scheduledStart" className={field}
        defaultValue={start?new Date(start.getTime()-start.getTimezoneOffset()*60000).toISOString().slice(0,16):''}/></label>
      <div className="flex flex-wrap items-end gap-2"><Button disabled={busy}>Save fixture</Button>
        {id && <Button type="button" variant="outline" disabled={busy} onClick={()=>{if(confirm('Cancel this fixture?')) void save({status:'ABANDONED'});}}>Cancel fixture</Button>}</div>
    </form>}
    {match && <Button className="mt-3" disabled={busy} onClick={()=>void save({},true)}>Simulate one delivery</Button>}
    <p role="status" className="mt-2">{notice}</p>
  </details>;
}
