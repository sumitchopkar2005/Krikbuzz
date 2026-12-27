'use client';

import * as React from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { apiFetch } from '@/lib/api';

export default function AdminMonitoringPage() {
  const [ai, setAi] = React.useState<any>(null);
  const [ws, setWs] = React.useState<any>(null);
  const [analytics, setAnalytics] = React.useState<any>(null);
  const [error, setError] = React.useState<string | null>(null);

  const load = React.useCallback(async () => {
    try {
      const [a, w, an] = await Promise.all([
        apiFetch<any>('/api/admin/ai/metrics'),
        apiFetch<any>('/api/admin/ws/metrics'),
        apiFetch<any>('/api/admin/analytics'),
      ]);
      setAi(a); setWs(w); setAnalytics(an);
      setError(null);
    } catch (e: any) {
      setError(e?.message ?? 'Failed to load monitoring data');
    }
  }, []);

  React.useEffect(() => {
    void load();
    const timer = window.setInterval(() => void load(), 8000);
    return () => window.clearInterval(timer);
  }, [load]);

  if (!ai && !error) return <p role="status">Loading monitoring data?</p>;
  return (
    <div className="space-y-4">
      <div>
        <p className="eyebrow">Operations</p>
        <h1 className="mt-1 text-2xl font-bold">AI, worker and WebSocket monitoring</h1>
        <p className="mt-1 text-sm text-muted-foreground">All values come from live backend metrics and queues.</p>
      </div>
      {error ? <p className="text-sm text-red-500">{error}</p> : null}

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>AI provider</CardTitle></CardHeader>
          <CardContent className="space-y-1 text-sm">
            <p>Provider: <strong>{ai?.provider?.provider ?? '—'}</strong></p>
            <p>Model: <strong>{ai?.provider?.model ?? '—'}</strong></p>
            <p>Configured: <strong>{ai?.provider?.configured ? 'Yes' : 'No (fallback only)'}</strong></p>
            <p>Available: <strong>{ai?.availability?.available ? 'Yes' : `No (${ai?.availability?.reason ?? 'unknown'})`}</strong></p>
            {ai?.availability?.cooldownUntil ? (
              <p>Cooldown until: <strong>{ai.availability.cooldownUntil}</strong> ({ai.availability.cooldownReason})</p>
            ) : null}
            <p>Daily budget: <strong>{ai?.availability?.budgets?.used ?? 0} / {ai?.availability?.budgets?.limit ?? 0}</strong></p>
            {ai?.availability?.budgets?.byFeature ? (
              <p className="text-muted-foreground">
                Ask {ai.availability.budgets.byFeature.ask.used}/{ai.availability.budgets.byFeature.ask.limit} · moderation{' '}
                {ai.availability.budgets.byFeature.moderation.used}/{ai.availability.budgets.byFeature.moderation.limit} · summary{' '}
                {ai.availability.budgets.byFeature.summary.used}/{ai.availability.budgets.byFeature.summary.limit} · commentary{' '}
                {ai.availability.budgets.byFeature.commentary.used}/{ai.availability.budgets.byFeature.commentary.limit}
              </p>
            ) : null}
            <p>LLM commentary: <strong>{ai?.commentary?.llm ?? 0}</strong></p>
            <p>Fallback commentary: <strong>{ai?.commentary?.fallback ?? 0}</strong></p>
            <p>Innings summaries: <strong>{ai?.summaries ?? 0}</strong></p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Worker and queues</CardTitle></CardHeader>
          <CardContent className="space-y-1 text-sm">
            <p>Worker online: <strong>{ai?.worker?.online ? 'Yes' : 'No'}</strong></p>
            <p>Last heartbeat: <strong>{ai?.worker?.heartbeatAt ?? '—'}</strong></p>
            {['commentary','summary'].map(key=><div key={key}>
              <h3 className="mt-2 font-semibold capitalize">{key} queue</h3>
              {ai?.queues?.[key] ? Object.entries(ai.queues[key] as Record<string,number>).map(([name,count])=>
                <span key={name} className="mr-3 inline-block">{name} <strong>{count}</strong></span>) : 'Unavailable'}
            </div>)}
            <p>LLM requests: <strong>{ai?.metrics?.llm_requests ?? 0}</strong> · failures: <strong>{ai?.metrics?.llm_failures ?? 0}</strong> · 429s: <strong>{ai?.metrics?.llm_429 ?? 0}</strong></p>
            <p>Budget denials: commentary <strong>{ai?.metrics?.budget_denied_commentary ?? 0}</strong> · ask <strong>{ai?.metrics?.budget_denied_ask ?? 0}</strong> · moderation <strong>{ai?.metrics?.budget_denied_moderation ?? 0}</strong></p>
            <p>Commentary batches: <strong>{ai?.metrics?.llm_commentary_batches ?? 0}</strong> · validation failures: <strong>{ai?.metrics?.summary_validation_failed ?? 0}</strong></p>
            <p>Jobs completed: <strong>{ai?.metrics?.jobs_completed ?? 0}</strong> · failed: <strong>{ai?.metrics?.jobs_failed ?? 0}</strong></p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>WebSocket connections</CardTitle></CardHeader>
          <CardContent className="space-y-1 text-sm">
            {Object.entries(ws?.replicas ?? {}).map(([id,value])=><p key={id}>{id} / {(value as {totalConnections:number}|null)?.totalConnections ?? 'No recent sample'}</p>)}
            <p>Total connections: <strong>{ws?.totalConnections ?? 0}</strong></p>
            {ws?.matches && Object.keys(ws.matches).length ? (
              Object.entries(ws.matches as Record<string, number>).map(([match, count]) => (
                <p key={match}>Match {match}: <strong>{count}</strong></p>
              ))
            ) : (
              <p className="text-muted-foreground">No active WebSocket connections.</p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Moderation and activity</CardTitle></CardHeader>
          <CardContent className="space-y-1 text-sm">
            {ai?.push && <p>Push service accepted {ai.push.sent} / failed {ai.push.failed} / expired {ai.push.removed}</p>}
            <p>Users: <strong>{analytics?.users ?? 0}</strong></p>
            <p>Chat messages: <strong>{analytics?.chatMessages ?? 0}</strong></p>
            <p>Predictions: <strong>{analytics?.predictions?.total ?? 0}</strong> (settled {analytics?.predictions?.settled ?? 0})</p>
            <p>Prediction accuracy: <strong>{analytics?.predictions?.accuracy ?? 0}%</strong></p>
            <p>AI commentary records: <strong>{analytics?.aiCommentary ?? 0}</strong></p>
          </CardContent>
        </Card>
      </div>
      <Operations />
      <p className="text-xs text-muted-foreground">Auto-refreshes every 8 seconds.</p>
    </div>
  );
}

type Ops = {
 users:{id:string;name:string;email:string;role:string}[];
 predictions:{status:string;_count:number}[];
 subscriptions:number; pending:number; oldest:{createdAt:string;attempts:number}|null;
 failed:{queue:string;id:string;attempts:number}[];queuesAvailable:boolean;
};
type Report = {id:string;reason:string|null;message:{id:string;text:string;matchId:string;userId:string}|null};
function Operations(){
 const [ops,setOps]=React.useState<Ops>();
 const [reports,setReports]=React.useState<Report[]>([]);
 const [q,search]=React.useState('');
 const [matchId,select]=React.useState('demo');
 const [notice,notify]=React.useState('');
 const [revision,reload]=React.useState(0);
 React.useEffect(()=>{
   let active=true;
   const load=()=>Promise.all([apiFetch<Ops>('/api/admin/operations?q='+encodeURIComponent(q)),apiFetch<{reports:Report[]}>('/api/admin/chat/reports')])
     .then(([data,r])=>{if(active){setOps(data);setReports(r.reports);}}).catch(()=>{if(active) notify('Operations data unavailable.');});
   const timer=setTimeout(load,300), interval=setInterval(load,15000);
   return ()=>{active=false;clearTimeout(timer);clearInterval(interval)};
 },[q,revision]);
 async function act(label:string,url:string,remove=false){
   if(!confirm(label+'?'))return;
   try {await apiFetch(url,{method:remove?'DELETE':'POST',body:remove?undefined:{minutes:60}});
     notify('Action completed.');reload(r=>r+1);
   }catch{notify('Action failed. Refresh and check the current status.');}
 }
 const btn='rounded border border-border px-2 py-1 text-xs hover:bg-muted';
 return <Card><CardHeader><CardTitle>Delivery and moderation</CardTitle></CardHeader>
   <CardContent className="space-y-4 text-sm">
    <p role="status">{notice}</p>
    {ops && <><p>{ops.subscriptions} push subscriptions / {ops.pending} unpublished events
      {ops.oldest && ' / oldest '+new Date(ops.oldest.createdAt).toLocaleString()+' / attempts '+ops.oldest.attempts}</p>
      <p>Predictions {ops.predictions.map(p=>p.status+' '+p._count).join(' / ') || 'None'}</p>
      <h3 className="font-semibold">Failed AI jobs</h3>
      {!ops.queuesAvailable?'Queue data unavailable':ops.failed.length===0?'No failed jobs':null}
      {ops.failed.map(job=><div className="break-all" key={job.id}>{job.id} / {job.attempts} attempts{' '}
        <button className={btn} onClick={()=>void act('Retry '+job.id,'/api/admin/jobs/'+job.queue+'/'+encodeURIComponent(job.id)+'/retry')}>Retry</button></div>)}
    </>}
    <h3 className="font-semibold">Reported messages</h3>
    {ops && !reports.some(r=>r.message) && <p>No active reports</p>}
    {reports.map(({id,message:m,reason})=>m && <div key={id} className="break-words">{m.text} {reason && ' / '+reason}{' '}
      <button className={btn} onClick={()=>void act('Remove reported message','/api/matches/'+m.matchId+'/chat/'+m.id,true)}>Remove</button></div>)}
    <h3 className="font-semibold">Chat restrictions</h3>
    <div className="flex flex-wrap gap-2"><input className="rounded border bg-card p-2" aria-label="Search users" placeholder="Search by name or email" value={q} onChange={e=>search(e.target.value)}/>
      <label>Match <input className="w-28 rounded border bg-card p-2" value={matchId} onChange={e=>select(e.target.value)}/></label></div>
    <p>Mute applies to one match. Suspension applies to all matches. Both last one hour.</p>
    {ops?.users.map(u=><div key={u.id} className="flex flex-wrap items-center gap-2 border-t pt-2">
      <span className="mr-auto break-all">{u.name} / {u.email} / {u.role}</span>
      {u.role==='fan' && ['mute','unmute','suspend','unsuspend'].map(action=><button className={btn} key={action} onClick={()=>void act(action+' '+u.name,'/api/matches/'+encodeURIComponent(matchId)+'/chat/users/'+u.id+'/'+action)}>{action}</button>)}
    </div>)}
   </CardContent></Card>
}
