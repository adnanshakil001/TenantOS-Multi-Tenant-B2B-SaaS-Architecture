import {
  createProjectSchema,
  idParamSchema,
  listProjectsQuerySchema,
  updateProjectSchema,
  type CreateProjectInput,
  type ListProjectsQuery,
  type UpdateProjectInput,
} from '@tenantos/shared';
import { Router } from 'express';
import { asyncHandler } from '../../lib/asyncHandler.js';
import { actorFromRequest } from '../../lib/tenantAudit.js';
import { authenticate } from '../../middleware/authenticate.js';
import { authorize } from '../../middleware/authorize.js';
import { requireTenant } from '../../middleware/tenantContext.js';
import { validateBody, validateParams, validateQuery } from '../../middleware/validate.js';
import {
  createProject,
  deleteProject,
  getProject,
  listProjects,
  updateProject,
} from './project.service.js';

export const projectRouter = Router();

projectRouter.use(requireTenant);

projectRouter.get(
  '/',
  authenticate,
  authorize('project:read'),
  validateQuery(listProjectsQuerySchema),
  asyncHandler(async (req, res) => {
    const result = await listProjects(
      req.tenant!.dbName,
      req.query as unknown as ListProjectsQuery,
    );
    res.status(200).json(result);
  }),
);

projectRouter.post(
  '/',
  authenticate,
  authorize('project:create'),
  validateBody(createProjectSchema),
  asyncHandler(async (req, res) => {
    const data = await createProject(
      req.tenant!.dbName,
      req.body as CreateProjectInput,
      actorFromRequest(req),
    );
    res.status(201).json({ data });
  }),
);

projectRouter.get(
  '/:id',
  authenticate,
  authorize('project:read'),
  validateParams(idParamSchema),
  asyncHandler(async (req, res) => {
    const data = await getProject(req.tenant!.dbName, req.params.id as string);
    res.status(200).json({ data });
  }),
);

projectRouter.patch(
  '/:id',
  authenticate,
  authorize('project:update'),
  validateParams(idParamSchema),
  validateBody(updateProjectSchema),
  asyncHandler(async (req, res) => {
    const data = await updateProject(
      req.tenant!.dbName,
      req.params.id as string,
      req.body as UpdateProjectInput,
    );
    res.status(200).json({ data });
  }),
);

projectRouter.delete(
  '/:id',
  authenticate,
  authorize('project:delete'),
  validateParams(idParamSchema),
  asyncHandler(async (req, res) => {
    await deleteProject(req.tenant!.dbName, req.params.id as string, actorFromRequest(req));
    res.status(204).send();
  }),
);
