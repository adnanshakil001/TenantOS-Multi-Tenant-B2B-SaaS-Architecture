import {
  idParamSchema,
  listMembersQuerySchema,
  updateMemberSchema,
  type ListMembersQuery,
  type UpdateMemberInput,
} from '@tenantos/shared';
import { Router } from 'express';
import { asyncHandler } from '../../lib/asyncHandler.js';
import { actorFromRequest } from '../../lib/tenantAudit.js';
import { authenticate } from '../../middleware/authenticate.js';
import { authorize } from '../../middleware/authorize.js';
import { requireTenant } from '../../middleware/tenantContext.js';
import { validateBody, validateParams, validateQuery } from '../../middleware/validate.js';
import { deleteMember, listMembers, updateMember } from './member.service.js';

export const memberRouter = Router();

memberRouter.use(requireTenant);

memberRouter.get(
  '/',
  authenticate,
  authorize('member:read'),
  validateQuery(listMembersQuerySchema),
  asyncHandler(async (req, res) => {
    const result = await listMembers(
      req.tenant!.dbName,
      req.query as unknown as ListMembersQuery,
    );
    res.status(200).json(result);
  }),
);

memberRouter.patch(
  '/:id',
  authenticate,
  authorize('member:manage'),
  validateParams(idParamSchema),
  validateBody(updateMemberSchema),
  asyncHandler(async (req, res) => {
    const data = await updateMember(
      req.tenant!.dbName,
      req.params.id as string,
      req.body as UpdateMemberInput,
      actorFromRequest(req),
    );
    res.status(200).json({ data });
  }),
);

memberRouter.delete(
  '/:id',
  authenticate,
  authorize('member:manage'),
  validateParams(idParamSchema),
  asyncHandler(async (req, res) => {
    await deleteMember(req.tenant!.dbName, req.params.id as string, actorFromRequest(req));
    res.status(204).send();
  }),
);
