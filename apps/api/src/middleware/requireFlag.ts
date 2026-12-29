import { ERROR_CODES } from '@tenantos/shared';
import type { NextFunction, Request, Response } from 'express';
import type { TenantFeatureFlags } from '../db/masterModels.js';
import { AppError } from '../lib/errors.js';

export type FeatureFlagKey = keyof TenantFeatureFlags;

/** Blocks a route group when the tenant's feature flag is disabled. */
export function requireFlag(flag: FeatureFlagKey) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const tenant = req.tenant;
    if (!tenant) {
      next(new AppError(404, ERROR_CODES.TENANT_NOT_FOUND, 'Workspace not found.'));
      return;
    }
    if (!tenant.featureFlags[flag]) {
      next(
        new AppError(
          403,
          ERROR_CODES.FEATURE_DISABLED,
          'This feature is disabled for this workspace.',
          [{ field: 'flag', message: flag }],
        ),
      );
      return;
    }
    next();
  };
}
