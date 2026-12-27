/* eslint-disable @typescript-eslint/no-require-imports */
// QA only. Own the process under test and leave all other replicas alone.
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const { randomUUID } = require('node:crypto');
const assert = require('node:assert/strict');
const WebSocket = require('../../apps/api/node_modules/ws');
const port = 49103;
const base = 'http://127.0.0.1:'+port;
const sleep = ms=>new Promise(resolve=>setTimeout(resolve,ms));
let api;
async function start(){
  api=spawn(process.execPath,['apps/api/dist/server.js'],{env:{...process.env,JWT_SECRET:randomUUID(),HOST:'127.0.0.1',API_PORT:String(port),LOG_LEVEL:'silent'},stdio:'ignore'});
  for(let i=0;i<100;i++){
    await sleep(200);
    assert.equal(api.exitCode,null);
    if(await fetch(base+'/api/ready').then(r=>r.ok).catch(()=>false))return;
  }
  throw Error('readiness timeout');
}
async function checkpoint(since,minimum){
  const ws=new WebSocket(base.replace('http','ws')+'/ws?matchId=demo&since='+since);
  let last=since;
  const deadline=setTimeout(()=>ws.terminate(),20000);
  try{
    await new Promise((resolve,reject)=>{
      ws.on('message',raw=>{
        const m=JSON.parse(raw.toString());
        if(m.type==='ball' && m.seq!==++last)reject(Error('sequence violation'));
        if(m.type==='synced' && m.lastSeq===last && last>=minimum)resolve();
      });
      ws.on('error',reject);
      ws.on('close',()=>reject(Error('closed before synchronisation')));
    });
    return {ws,last};
  } finally {clearTimeout(deadline);}
}
async function run(){
  await start();
  const seq=async()=> (await (await fetch(base+'/api/matches/demo')).json()).lastSeq;
  const cursor=await seq();
  const first=await checkpoint(cursor,cursor);
  const disconnected=once(first.ws,'close');
  api.kill('SIGKILL');
  await disconnected;
  await sleep(6600);
  await start();
  const high=await seq();
  assert(high>first.last);
  const replay=await checkpoint(first.last,high);
  replay.ws.close();
  console.log('API restart',first.last,high,replay.last);
}
run().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>api?.kill('SIGKILL'));
