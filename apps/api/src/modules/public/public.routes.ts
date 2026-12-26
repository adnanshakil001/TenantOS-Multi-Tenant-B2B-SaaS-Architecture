import {
  ERROR_CODES,
  type PublicTenantConfig,
  type SlugCheckResponse,
  validateTenantSlug,
} from '@tenantos/shared';
import { Router } from 'express';
import { getMasterModels } from '../../db/master.js';
import { AppError } from '../../lib/errors.js';
import { requireRoot, requireTenant } from '../../middleware/tenantContext.js';

export const publicRouter = Router();

publicRouter.get('/tenant-config', requireTenant, (req, res) => {
  const tenant = req.tenant!;
  const data: PublicTenantConfig = {
    slug: tenant.slug,
    name: tenant.name,
    branding: tenant.branding,
  };
  res.status(200).json({ data });
});

publicRouter.get('/tenants/check-slug', requireRoot, async (req, res, next) => {
  try {
    const rawSlug = typeof req.query.slug === 'string' ? req.query.slug : '';
    if (!rawSlug) {
      throw new AppError(422, ERROR_CODES.VALIDATION_ERROR, 'Query parameter "slug" is required.');
    }

    const check = validateTenantSlug(rawSlug);
    if (!check.valid) {
      const data: SlugCheckResponse = { available: false, reason: check.reason };
      res.status(200).json({ data });
      return;
    }

    const { Tenant } = getMasterModels();
    const existing = await Tenant.exists({ slug: check.slug });
    const data: SlugCheckResponse = existing
      ? { available: false, reason: 'taken' }
      : { available: true };
    res.status(200).json({ data });
  } catch (err) {
    next(err);
  }
});
