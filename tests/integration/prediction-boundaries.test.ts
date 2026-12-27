import { describe,it,expect,beforeEach,afterAll } from 'vitest';
import {prisma,stepMatchOnce} from '@krikbuzz/database';
import {submitPrediction,settleOver} from '../../apps/api/src/modules/predictions/predictions.service';
import {resetDatabase,seedBaseFixtures,disconnectTestDatabase} from '../helpers/fixtures';

beforeEach(async()=>{await resetDatabase();await seedBaseFixtures();});
afterAll(disconnectTestDatabase);

async function force(cycleId:string,outcome:'wide'|'noBall'|'six'|'dot'|'wicket'){
  const cycle = await prisma.matchCycle.findUniqueOrThrow({where:{id:cycleId}});
  const state = cycle.state as unknown as {probabilities:Record<string,number>};
  Object.assign(state.probabilities,{wide:0,noBall:0,bye:0,legBye:0,wicket:0,dot:0,one:0,two:0,three:0,four:0,six:0,[outcome]:1});
  await prisma.matchCycle.update({where:{id:cycleId},data:{state}});
}

describe('delivery transaction',()=>{
  it.each(['wide','noBall'] as const)('locks a first-slot %s and awards 10/3/0 once',async outcome=>{
    const first=await stepMatchOnce('demo');
    const cycleId=first.cycleId;
    const users=await Promise.all([0,1,2,3].map(i=>prisma.user.create({data:{
      email:'pick'+i+'@krikbuzz.test',name:'Reader '+i,passwordHash:'disabled-test-only'
    }})));
    await force(cycleId,'dot');
    for(let i=Number(first.ball.legalBall);i<6;i++)await stepMatchOnce('demo');
    for(const [i,bucket] of (['11+','6-10','0-5'] as const).entries()){
      await submitPrediction('demo',users[i]!.id,1,2,bucket,cycleId);
    }
    await force(cycleId,outcome);
    const delivery=await stepMatchOnce('demo');
    expect(delivery.ball).toMatchObject({legalBall:false,over:2});
    expect(await prisma.prediction.count({where:{status:'LOCKED'}})).toBe(3);
    await expect(submitPrediction('demo',users[3]!.id,1,2,'0-5',cycleId)).rejects.toMatchObject({statusCode:409});
    await expect(submitPrediction('demo',users[3]!.id,1,3,'0-5','stale')).rejects.toMatchObject({statusCode:409});
    await settleOver('demo',cycleId,1,2);
    expect(await prisma.prediction.count({where:{status:'SETTLED'}})).toBe(0);
    await force(cycleId,'six');
    for(let i=0;i<6;i++)await stepMatchOnce('demo');
    const list=()=>prisma.prediction.findMany({where:{cycleId},orderBy:{points:'desc'}});
    const rows=await list();
    expect(rows.map(p=>p.points)).toEqual([10,3,0]);
    expect(rows.every(p=>p.actualRuns===36+delivery.ball.totalRuns)).toBe(true);
    await Promise.all([settleOver('demo',cycleId,1,2),settleOver('demo',cycleId,1,2)]);
    expect(await list()).toEqual(rows);
  });

  it('cancels an incomplete over after all out',async()=>{
    const {cycleId}=await stepMatchOnce('demo');
    const fan=await prisma.user.findFirstOrThrow({where:{role:'fan'}});
    await submitPrediction('demo',fan.id,1,2,'0-5',cycleId);
    await force(cycleId,'wicket');
    for(let i=0;i<12;i++){
      const ball=await stepMatchOnce('demo');
      if(ball.ball.score.wickets===10) break;
    }
    expect(await prisma.prediction.findFirstOrThrow({where:{cycleId}})).toMatchObject({status:'CANCELLED',points:0});
  });
});
