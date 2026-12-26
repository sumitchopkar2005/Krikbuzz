import type { Request, RequestHandler } from 'express';
import type { ZodTypeAny } from 'zod';

export interface ValidationSchemas {
  params?: ZodTypeAny;
  query?: ZodTypeAny;
  body?: ZodTypeAny;
}

/** Parse and replace request input with validated, typed values. Invalid input throws ZodError -> 422. */
export function validate(schemas: ValidationSchemas): RequestHandler {
  return (req, _res, next) => {
    try {
      if (schemas.params) {
        req.validatedParams = schemas.params.parse(req.params) as Record<string, string>;
      }
      if (schemas.query) {
        req.validatedQuery = schemas.query.parse(req.query);
      }
      if (schemas.body) {
        req.validatedBody = schemas.body.parse(req.body === undefined ? {} : req.body);
      }
      next();
    } catch (error) {
      next(error);
    }
  };
}

export function bodyOf<T>(req: Request): T {
  return req.validatedBody as T;
}

export function queryOf<T>(req: Request): T {
  return req.validatedQuery as T;
}

export function paramsOf<T>(req: Request): T {
  return req.validatedParams as T;
}
