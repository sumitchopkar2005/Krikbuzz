import {test, expect} from '@playwright/test';
import {ADMIN,FAN} from './helpers';

test.use({ baseURL: process.env.NEXT_PUBLIC_API_URL || process.env.E2E_BASE_URL || 'http://localhost:3000' });

test('admin controls a disposable fixture and moderates its chat',async({request})=>{
  const signIn=async(account:typeof ADMIN)=>{
    const login=await request.post('/api/auth/login',{data:account});
    expect(login.status()).toBe(200);
    const {token,user}=await login.json();
    return {headers:{Authorization:'Bearer '+token},user};
  };
  const {headers}=await signIn(ADMIN);
  const fan=await signIn(FAN);
  const teams=(await (await request.get('/api/admin/teams',{headers})).json()).teams;
  const data={title:'QA exhibition',venue:'Practice ground',homeTeamId:teams[0].id,awayTeamId:teams[1].id,scheduledStart:new Date().toISOString()};
  expect((await request.post('/api/admin/matches',{headers:fan.headers,data})).status()).toBe(403);
  const created=await request.post('/api/admin/matches',{headers,data});
  expect(created.status()).toBe(201);
  const {id}=await created.json();
  expect(id).toMatch(/^fixture-/);
  const fixture='/api/admin/matches/'+id;
  expect((await request.patch(fixture,{headers,data:{...data,title:'QA warmup'}})).status()).toBe(200);
  const chat='/api/matches/'+id+'/chat';
  const sent=await request.post(chat,{headers:fan.headers,data:{text:'Good luck to both sides!'}});
  expect(sent.status()).toBe(201);
  const message=chat+'/'+(await sent.json()).messageId;
  expect((await request.post(message+'/report',{headers:fan.headers,data:{reason:'QA review'}})).status()).toBe(200);
  expect((await request.delete(message,{headers})).status()).toBe(200);
  expect((await request.patch(fixture,{headers,data:{status:'ABANDONED'}})).status()).toBe(200);
  expect((await request.patch(fixture,{headers,data})).status()).toBe(409);
  const ops=await request.get('/api/admin/operations?q='+encodeURIComponent(fan.user.email),{headers});
  expect((await ops.json()).users[0].id).toBe(fan.user.id);
});
