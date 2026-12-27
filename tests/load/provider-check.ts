/** Explicit opt-in only. Uses the application's real Redis reservations. */
import { prisma } from '../../packages/database/src';
import { ask } from '../../apps/api/src/modules/ask/ask.service';
import { getAIStatus, moderateText, llmChat } from '../../apps/api/src/services/ai';
import { redisService } from '../../apps/api/src/services/redis';
import { summaryChoices, validateSummaryHighlights } from '../../apps/worker/src/summary-validation';

async function verify() {
  if(process.env.VERIFY_PROVIDER !== 'yes') throw Error('Set VERIFY_PROVIDER=yes for metered checks');
  await redisService.connect();
  const status = await getAIStatus();
  if (!status.available) throw Error('Provider unavailable');
  const match=await prisma.match.findUniqueOrThrow({where:{publicId:'demo'}});
  const innings=await prisma.innings.findFirstOrThrow({where:{matchId:match.id,status:'COMPLETED'},orderBy:{completedAt:'desc'},include:{battingTeam:true}});
  const top=await prisma.battingStatistics.findFirstOrThrow({where:{inningsId:innings.id},orderBy:{runs:'desc'}});
  const best=await prisma.bowlingStatistics.findFirstOrThrow({where:{inningsId:innings.id},orderBy:[{wickets:'desc'},{runsConceded:'asc'}]});
  const batter=await prisma.player.findUniqueOrThrow({where:{id:top.playerId}});
  const bowler=await prisma.player.findUniqueOrThrow({where:{id:best.playerId}});
  const facts={team:innings.battingTeam.name,totalRuns:innings.totalRuns,wickets:innings.wickets,
    overs:Math.floor(innings.legalBalls/6)+'.'+innings.legalBalls%6,runRate:(innings.totalRuns*6/innings.legalBalls).toFixed(2),
    topBatter:batter.fullName+' '+top.runs+' runs',topBatterName:batter.fullName,topBatterRuns:top.runs,
    topBowler:bowler.fullName+' '+best.wickets+'/'+best.runsConceded,topBowlerName:bowler.fullName,
    topBowlerWickets:best.wickets,topBowlerConceded:best.runsConceded};
  const answer=await ask('demo','Who is the top scorer?');
  console.log('Top scorer answer',answer.answer);
  console.log('Unsupported', (await ask('demo','Who will win tomorrow?')).answer);
  const moderation=await moderateText('Great timing through cover!');
  console.log('Moderation',moderation.allowed,moderation.unavailable);
  const out=await llmChat([{role:'system',content:'Return JSON with key highlights. Select exactly one sentence per group in order, copied verbatim.'},
    {role:'user',content:JSON.stringify(summaryChoices(facts))}],true,'summary');
  const lines=JSON.parse(out).highlights;
  if (!Array.isArray(lines) || validateSummaryHighlights(lines,facts)) throw Error('Summary rejected');
  console.log('Validated provider summary',lines);
  if(!moderation.allowed || moderation.unavailable || !answer.answer.includes('Top batters:')) throw Error('Check failed');
}
verify().then(()=>process.exit(0)).catch(e=>{console.error('Verification stopped', e.code ?? e.name);process.exit(1)});
