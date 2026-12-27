/* eslint-disable @typescript-eslint/no-require-imports */
// Run against two isolated replicas sharing a disposable database and Redis.
const assert = require('node:assert/strict');
const servers = process.argv.slice(2);
assert.equal(servers.length,2,'Pass the two test API origins');
async function post(i,path,body,token){
  return fetch(servers[i%2]+'/api/'+path,{method:'POST',headers:{
    'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})
  },body:JSON.stringify(body),signal:AbortSignal.timeout(15000)});
}
async function run(){
  const email='qa-'+Date.now()+'@krikbuzz.test';
  const login=await post(0,'auth/signup',{email,name:'Test Reader',password:'Local-check-8Aa!'});
  assert.equal(login.status,201);
  const {token}=await login.json();
  const chat=(i)=>post(i,'matches/demo/chat',{text:'Good shot '+i},token);
  const replies=await Promise.all(Array.from({length:8},(_,i)=>chat(i)));
  const counts=replies.map(r=>r.status).sort();
  assert.deepEqual(counts,[201,201,201,201,201,429,429,429]);
  await new Promise(resolve=>setTimeout(resolve,10100));
  assert.equal((await chat(9)).status,201);
  const bad=await post(0,'matches/demo/chat',{text:'you are an idiot'},token);
  assert.equal(bad.status,422);
  console.log('Two replicas: five accepted, three rate limited, window expired, abuse rejected.');
}
run().catch(e=>{console.error(e);process.exitCode=1;});
