import {
  createRoleSchema,
  idParamSchema,
  updateRoleSchema,
  type CreateRoleInput,
  type UpdateRoleInput,
} from '@tenantos/shared';
import { Router } from 'express';
import { asyncHandler } from '../../lib/asyncHandler.js';
import { actorFromRequest } from '../../lib/tenantAudit.js';
import { authenticate } from '../../middleware/authenticate.js';
import { authorize } from '../../middleware/authorize.js';
import { requireTenant } from '../../middleware/tenantContext.js';
import { validateBody, validateParams } from '../../middleware/validate.js';
import {
  createRole,
  deleteRole,
  listPermissionCatalog,
  listRoles,
  updateRole,
} from './role.service.js';

export const permissionRouter = Router();

permissionRouter.use(requireTenant);

permissionRouter.get(
  '/',
  authenticate,
  authorize('role:read'),
  asyncHandler(async (_req, res) => {
    res.status(200).json({ data: listPermissionCatalog() });
  }),
);

export const roleRouter = Router();

roleRouter.use(requireTenant);

roleRouter.get(
  '/',
  authenticate,
  authorize('role:read'),
  asyncHandler(async (req, res) => {
    const result = await listRoles(req.tenant!.dbName);
    res.status(200).json(result);
  }),
);

roleRouter.post(
  '/',
  authenticate,
  authorize('role:manage'),
  validateBody(createRoleSchema),
  asyncHandler(async (req, res) => {
    const data = await createRole(
      req.tenant!.dbName,
      req.body as CreateRoleInput,
      actorFromRequest(req),
    );
    res.status(201).json({ data });
  }),
);

roleRouter.patch(
  '/:id',
  authenticate,
  authorize('role:manage'),
  validateParams(idParamSchema),
  validateBody(updateRoleSchema),
  asyncHandler(async (req, res) => {
    const data = await updateRole(
      req.tenant!.dbName,
      req.params.id as string,
      req.body as UpdateRoleInput,
      actorFromRequest(req),
    );
    res.status(200).json({ data });
  }),
);

roleRouter.delete(
  '/:id',
  authenticate,
  authorize('role:manage'),
  validateParams(idParamSchema),
  asyncHandler(async (req, res) => {
    await deleteRole(req.tenant!.dbName, req.params.id as string, actorFromRequest(req));
    res.status(204).send();
  }),
);
