import type { NextFunction, Request, RequestHandler, Response } from 'express';
import { ZodError } from 'zod';
import { DomainError } from '@krikbuzz/database';
import { isProduction } from '../config/env';
import { logger } from '../logger';
import { AppError } from '../utils/errors';

export const notFoundHandler: RequestHandler = (req, _res, next) => {
  next(new AppError(404, 'ROUTE_NOT_FOUND', `Route ${req.method} ${req.path} was not found`));
};

interface ErrorBody {
  code: string;
  message: string;
  details?: unknown;
  requestId?: string;
}

function prismaErrorCode(error: unknown): string | null {
  if (error && typeof error === 'object' && 'code' in error) {
    const code = (error as { code?: unknown }).code;
    if (typeof code === 'string' && /^P\d{4}$/.test(code)) return code;
  }
  return null;
}

/** Central error handler: consistent error shape, no stack traces or internals leaked. */
export function errorHandler(error: unknown, req: Request, res: Response, _next: NextFunction): void {
  let status = 500;
  let code = 'INTERNAL_ERROR';
  let message = 'An unexpected error occurred';
  let details: unknown;

  if (error instanceof AppError) {
    status = error.statusCode;
    code = error.code;
    message = error.message;
    details = error.details;
  } else if (error instanceof DomainError) {
    status = error.statusCode;
    code = error.code;
    message = error.message;
    details = error.details;
  } else if (error instanceof ZodError) {
    status = 422;
    code = 'VALIDATION_ERROR';
    message = 'Request validation failed';
    details = error.issues.map((issue) => ({
      path: issue.path.join('.') || '(root)',
      message: issue.message,
    }));
  } else if (prismaErrorCode(error)) {
    const pCode = prismaErrorCode(error);
    if (pCode === 'P2002') {
      status = 409;
      code = 'CONFLICT';
      message = 'A record with these details already exists';
    } else if (pCode === 'P2025') {
      status = 404;
      code = 'NOT_FOUND';
      message = 'The requested record was not found';
    } else if (pCode === 'P2003') {
      status = 409;
      code = 'REFERENCE_CONFLICT';
      message = 'This record is referenced by other data';
    } else if (pCode === 'P2024') {
      status = 503;
      code = 'SERVICE_OVERLOADED';
      message = 'Database is busy; retry shortly.';
      res.set('Retry-After', '1');
    } else {
      status = 500;
      code = 'DATABASE_ERROR';
      message = 'A database error occurred';
    }
  } else if (error && typeof error === 'object' && 'type' in error) {
    const type = (error as { type?: string }).type;
    if (type === 'entity.too.large') {
      status = 413;
      code = 'PAYLOAD_TOO_LARGE';
      message = 'Request body is too large';
    } else if (type === 'entity.parse.failed') {
      status = 400;
      code = 'INVALID_JSON';
      message = 'Request body is not valid JSON';
    }
  }

  const requestId = req.requestId;
  if (status >= 500) {
    logger.error({ err: error, requestId, path: req.path, method: req.method }, 'Unhandled request error');
  } else {
    logger.debug({ code, requestId, path: req.path, method: req.method }, 'Request rejected');
  }

  const body: ErrorBody = {
    code,
    message: status >= 500 && status !== 503 && isProduction ? 'An unexpected error occurred' : message,
  };
  if (details !== undefined) body.details = details;
  if (requestId) body.requestId = requestId;

  if (res.headersSent) return;
  res.status(status).json({ error: body });
}
