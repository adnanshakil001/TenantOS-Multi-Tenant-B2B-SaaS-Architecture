import { ERROR_CODES, hasPermission, type Permission } from '@tenantos/shared';
import type { NextFunction, Request, Response } from 'express';
import { AppError } from '../lib/errors.js';

/**
 * Server-side RBAC enforcement point. Always runs after `authenticate`, which
 * reloads membership and role-derived permissions from the tenant DB per request.
 */
export function authorize(permission: Permission) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.auth) {
      next(new AppError(401, ERROR_CODES.UNAUTHENTICATED, 'Authentication required.'));
      return;
    }
    if (!hasPermission(req.auth.permissions, permission)) {
      next(
        new AppError(403, ERROR_CODES.FORBIDDEN, 'You do not have permission to do that.', [
          { field: 'required', message: permission, required: permission },
        ]),
      );
      return;
    }
    next();
  };
}
