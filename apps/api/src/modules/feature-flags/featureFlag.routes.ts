import { updateFeatureFlagsSchema, type UpdateFeatureFlagsInput } from '@tenantos/shared';
import { Router } from 'express';
import { asyncHandler } from '../../lib/asyncHandler.js';
import { actorFromRequest } from '../../lib/tenantAudit.js';
import { authenticate } from '../../middleware/authenticate.js';
import { authorize } from '../../middleware/authorize.js';
import { requireTenant } from '../../middleware/tenantContext.js';
import { validateBody } from '../../middleware/validate.js';
import { getFeatureFlags, updateFeatureFlags } from './featureFlag.service.js';

export const featureFlagRouter = Router();

featureFlagRouter.use(requireTenant);

featureFlagRouter.get(
  '/',
  authenticate,
  authorize('featureFlag:read'),
  asyncHandler(async (req, res) => {
    res.status(200).json({ data: getFeatureFlags(req.tenant!) });
  }),
);

featureFlagRouter.patch(
  '/',
  authenticate,
  authorize('featureFlag:manage'),
  validateBody(updateFeatureFlagsSchema),
  asyncHandler(async (req, res) => {
    const data = await updateFeatureFlags(
      req.tenant!,
      req.body as UpdateFeatureFlagsInput,
      actorFromRequest(req),
    );
    res.status(200).json({ data });
  }),
);
