import { randomUUID } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { RequestHandler } from 'express';
import pinoHttp from 'pino-http';
import { logger } from '../logger';

/** Assigns a correlation ID to every request and mirrors it in the response header. */
export const requestContext: RequestHandler = (req, res, next) => {
  const headerId = req.headers['x-request-id'];
  const requestId = typeof headerId === 'string' && /^[A-Za-z0-9_-]{8,64}$/.test(headerId) ? headerId : randomUUID();
  req.requestId = requestId;
  res.setHeader('x-request-id', requestId);
  next();
};

export const httpLogger = pinoHttp({
  logger,
  genReqId: (req: IncomingMessage) => (req as IncomingMessage & { requestId?: string }).requestId ?? randomUUID(),
  customLogLevel: (_req, res, err) => {
    if (err || res.statusCode >= 500) return 'error';
    if (res.statusCode >= 400) return 'warn';
    return 'info';
  },
  autoLogging: {
    ignore: (req) => req.url === '/api/health' || req.url === '/api/ready',
  },
  serializers: {
    req: (req: IncomingMessage & { id?: string }) => ({
      id: req.id,
      method: req.method,
      url: req.url,
    }),
    res: (res: ServerResponse) => ({ statusCode: res.statusCode }),
  },
  customProps: (req: IncomingMessage) => {
    const enriched = req as IncomingMessage & { requestId?: string; user?: { id: string } };
    return { requestId: enriched.requestId, userId: enriched.user?.id };
  },
});
