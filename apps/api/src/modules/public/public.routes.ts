import {
  ERROR_CODES,
  provisionTenantSchema,
  type PublicTenantConfig,
  type SlugCheckResponse,
  validateTenantSlug,
} from '@tenantos/shared';
import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { env } from '../../config/env.js';
import { getMasterModels } from '../../db/master.js';
import { AppError } from '../../lib/errors.js';
import { requireRoot, requireTenant } from '../../middleware/tenantContext.js';
import { validateBody } from '../../middleware/validate.js';
import { provisionTenant } from '../tenants/provisioning.service.js';

export const publicRouter = Router();

const provisionRateLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => env.NODE_ENV === 'test',
  handler: (_req, _res, next) => {
    next(
      new AppError(
        429,
        ERROR_CODES.RATE_LIMITED,
        'Too many workspace creations. Please try again later.',
      ),
    );
  },
});

publicRouter.get('/tenant-config', requireTenant, (req, res) => {
  const tenant = req.tenant!;
  const data: PublicTenantConfig = {
    slug: tenant.slug,
    name: tenant.name,
    branding: tenant.branding,
  };
  // Branding can change at any time; never let the browser serve a stale cached copy.
  res.set('Cache-Control', 'no-store');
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

publicRouter.post(
  '/tenants',
  requireRoot,
  provisionRateLimiter,
  validateBody(provisionTenantSchema),
  async (req, res, next) => {
    try {
      const data = await provisionTenant(req.body, env.BASE_DOMAIN);
      res.status(201).json({ data });
    } catch (err) {
      next(err);
    }
  },
);
