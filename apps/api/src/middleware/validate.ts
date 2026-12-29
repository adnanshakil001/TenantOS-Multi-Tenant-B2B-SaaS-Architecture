import { ERROR_CODES, type ApiErrorDetail } from '@tenantos/shared';
import type { NextFunction, Request, Response } from 'express';
import type { ZodError, ZodTypeAny } from 'zod';
import { AppError } from '../lib/errors.js';

function parseDetails(error: ZodError): ApiErrorDetail[] {
  return error.issues.map((issue) => ({
    field: issue.path.join('.') || undefined,
    message: issue.message,
  }));
}

export function validateBody<T extends ZodTypeAny>(schema: T) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      next(
        new AppError(
          422,
          ERROR_CODES.VALIDATION_ERROR,
          'Invalid request payload.',
          parseDetails(parsed.error),
        ),
      );
      return;
    }
    req.body = parsed.data;
    next();
  };
}

export function validateQuery<T extends ZodTypeAny>(schema: T) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const parsed = schema.safeParse(req.query);
    if (!parsed.success) {
      next(
        new AppError(
          422,
          ERROR_CODES.VALIDATION_ERROR,
          'Invalid query parameters.',
          parseDetails(parsed.error),
        ),
      );
      return;
    }
    // Express 5 defines req.query as a prototype getter; redefine on the instance.
    Object.defineProperty(req, 'query', {
      value: parsed.data,
      writable: true,
      configurable: true,
      enumerable: true,
    });
    next();
  };
}

export function validateParams<T extends ZodTypeAny>(schema: T) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const parsed = schema.safeParse(req.params);
    if (!parsed.success) {
      next(
        new AppError(
          422,
          ERROR_CODES.VALIDATION_ERROR,
          'Invalid route parameters.',
          parseDetails(parsed.error),
        ),
      );
      return;
    }
    req.params = parsed.data as typeof req.params;
    next();
  };
}
