import * as svc from './predictions.service';

export async function submit(matchId: string, userId: string, innings: number, over: number, bucket: any, cycleId?: string) {
  return svc.submitPrediction(matchId, userId, innings, over, bucket, cycleId);
}
export async function leaderboard(matchId: string, cycleId?: string) {
  return svc.getLeaderboard(matchId, cycleId);
}
export async function me(matchId: string, userId: string) {
  return svc.getUserPredictionStats(matchId, userId);
}
export async function settleOver(matchId: string, cycleId: string, innings: number, over: number) {
  return svc.settleOver(matchId, cycleId, innings, over);
}
