import type { RequestHandler } from 'express';
import { bodyOf, paramsOf, queryOf } from '../../middleware/validate';
import * as matchesService from './matches.service';
import * as scorecardService from '../scorecard/scorecard.service';
import { writeAuditLog } from '../../services/audit';

export const listMatchesController: RequestHandler = async (req, res) => {
  const query = queryOf<{ status: string; q?: string; limit: number }>(req);
  const result = await matchesService.listMatches(query);
  res.status(200).json(result);
};

export const getMatchController: RequestHandler = async (req, res) => {
  const { id } = paramsOf<{ id: string }>(req);
  const match = await matchesService.getMatchDetail(id);
  res.status(200).json(match);
};

export const getBallsController: RequestHandler = async (req, res) => {
  const { id } = paramsOf<{ id: string }>(req);
  const { since } = queryOf<{ since: number }>(req);
  const result = await matchesService.getBalls(id, since);
  res.status(200).json(result);
};

export const getCyclesController: RequestHandler = async (req, res) => {
  const { id } = paramsOf<{ id: string }>(req);
  const result = await matchesService.getCycles(id);
  res.status(200).json(result);
};

export const getPartnershipsController: RequestHandler = async (req, res) => {
  const { id } = paramsOf<{ id: string }>(req);
  const { cycleId } = queryOf<{ cycleId?: string }>(req);
  const result = await matchesService.getPartnerships(id, cycleId);
  res.status(200).json(result);
};

export const getCommentaryController: RequestHandler = async (req, res) => {
  const { id } = paramsOf<{ id: string }>(req);
  const query = queryOf<{
    cycleId?: string;
    innings?: number;
    filter: 'all' | 'wickets' | 'boundaries' | 'extras';
    limit: number;
    beforeSeq?: number;
  }>(req);
  const result = await matchesService.getCommentary(id, query);
  res.status(200).json(result);
};

export const getScorecardController: RequestHandler = async (req, res) => {
  const { id } = paramsOf<{ id: string }>(req);
  const { cycleId } = queryOf<{ cycleId?: string }>(req);
  const result = await scorecardService.getScorecard(id, { cycleId });
  res.status(200).json(result);
};

export const getStatsController: RequestHandler = async (req, res) => {
  const { id } = paramsOf<{ id: string }>(req);
  const { cycleId } = queryOf<{ cycleId?: string }>(req);
  const result = await scorecardService.getMatchStats(id, { cycleId });
  res.status(200).json(result);
};

export const simulateController: RequestHandler = async (req, res) => {
  const { id } = paramsOf<{ id: string }>(req);
  const body = bodyOf<{ idempotencyKey?: string }>(req);
  const headerKey = req.headers['idempotency-key'];
  const headerValue =
    typeof headerKey === 'string' && /^[A-Za-z0-9_.:-]{8,100}$/.test(headerKey) ? headerKey : undefined;
  const idempotencyKey = body.idempotencyKey ?? headerValue;
  const result = await matchesService.simulateMatch(id, idempotencyKey);
  // Manual simulation is an administrative action: record who triggered it and what was produced.
  await writeAuditLog({
    actorId: req.user?.id ?? null,
    action: 'match.simulate',
    entityType: 'match',
    entityId: result.matchId,
    metadata: {
      seq: result.seq,
      cycleNumber: result.cycleNumber,
      cycleStarted: result.cycleStarted,
      idempotent: result.idempotent,
      idempotencyKey: idempotencyKey ?? null,
    },
    ip: req.ip ?? null,
    requestId: req.requestId,
  });
  res.status(200).json(result);
};
