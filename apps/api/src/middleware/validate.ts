import { ERROR_CODES, type ApiErrorDetail } from '@tenantos/shared';
import type { NextFunction, Request, Response } from 'express';
import type { ZodTypeAny } from 'zod';
import { AppError } from '../lib/errors.js';

export function validateBody<T extends ZodTypeAny>(schema: T) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      const details: ApiErrorDetail[] = parsed.error.issues.map((issue) => ({
        field: issue.path.join('.') || undefined,
        message: issue.message,
      }));
      next(new AppError(422, ERROR_CODES.VALIDATION_ERROR, 'Invalid request payload.', details));
      return;
    }
    req.body = parsed.data;
    next();
  };
}
