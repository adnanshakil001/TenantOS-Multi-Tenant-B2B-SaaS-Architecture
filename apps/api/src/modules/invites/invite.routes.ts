import {
  createInviteSchema,
  idParamSchema,
  listInvitesQuerySchema,
  type CreateInviteInput,
  type ListInvitesQuery,
} from '@tenantos/shared';
import { Router } from 'express';
import { asyncHandler } from '../../lib/asyncHandler.js';
import { actorFromRequest } from '../../lib/tenantAudit.js';
import { authenticate } from '../../middleware/authenticate.js';
import { authorize } from '../../middleware/authorize.js';
import { requireTenant } from '../../middleware/tenantContext.js';
import { validateBody, validateParams, validateQuery } from '../../middleware/validate.js';
import { createInvite, listInvites, revokeInvite } from './invite.service.js';

export const inviteRouter = Router();

inviteRouter.use(requireTenant);

inviteRouter.get(
  '/',
  authenticate,
  authorize('member:read'),
  validateQuery(listInvitesQuerySchema),
  asyncHandler(async (req, res) => {
    const result = await listInvites(
      req.tenant!.dbName,
      req.query as unknown as ListInvitesQuery,
    );
    res.status(200).json(result);
  }),
);

inviteRouter.post(
  '/',
  authenticate,
  authorize('member:invite'),
  validateBody(createInviteSchema),
  asyncHandler(async (req, res) => {
    const data = await createInvite(
      req.tenant!.dbName,
      req.body as CreateInviteInput,
      actorFromRequest(req),
    );
    res.status(201).json({ data });
  }),
);

inviteRouter.delete(
  '/:id',
  authenticate,
  authorize('member:invite'),
  validateParams(idParamSchema),
  asyncHandler(async (req, res) => {
    await revokeInvite(
      req.tenant!.dbName,
      req.params.id as string,
      actorFromRequest(req),
    );
    res.status(204).send();
  }),
);
