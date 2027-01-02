import { listAuditLogsQuerySchema, type ListAuditLogsQuery } from '@tenantos/shared';
import { Router } from 'express';
import { asyncHandler } from '../../lib/asyncHandler.js';
import { authenticate } from '../../middleware/authenticate.js';
import { authorize } from '../../middleware/authorize.js';
import { requireFlag } from '../../middleware/requireFlag.js';
import { requireTenant } from '../../middleware/tenantContext.js';
import { validateQuery } from '../../middleware/validate.js';
import { listAuditLogs } from './audit.service.js';

export const auditLogRouter = Router();

auditLogRouter.use(requireTenant);

auditLogRouter.get(
  '/',
  authenticate,
  requireFlag('auditLog'),
  authorize('auditLog:read'),
  validateQuery(listAuditLogsQuerySchema),
  asyncHandler(async (req, res) => {
    const result = await listAuditLogs(
      req.tenant!.dbName,
      req.query as unknown as ListAuditLogsQuery,
    );
    res.status(200).json(result);
  }),
);
