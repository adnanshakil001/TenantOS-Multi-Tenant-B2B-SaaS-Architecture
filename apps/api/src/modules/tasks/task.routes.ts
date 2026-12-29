import {
  createTaskSchema,
  idParamSchema,
  listTasksQuerySchema,
  updateTaskSchema,
  type CreateTaskInput,
  type ListTasksQuery,
  type UpdateTaskInput,
} from '@tenantos/shared';
import { Router } from 'express';
import { asyncHandler } from '../../lib/asyncHandler.js';
import { actorFromRequest } from '../../lib/tenantAudit.js';
import { authenticate } from '../../middleware/authenticate.js';
import { authorize } from '../../middleware/authorize.js';
import { requireFlag } from '../../middleware/requireFlag.js';
import { requireTenant } from '../../middleware/tenantContext.js';
import { validateBody, validateParams, validateQuery } from '../../middleware/validate.js';
import {
  createTask,
  deleteTask,
  getTask,
  listProjectTasks,
  updateTask,
} from './task.service.js';

/** Mounted at /api/v1/projects/:id/tasks (mergeParams exposes `:id`). */
export const projectTaskRouter = Router({ mergeParams: true });
projectTaskRouter.use(requireTenant);

projectTaskRouter.get(
  '/',
  authenticate,
  requireFlag('tasks'),
  authorize('task:read'),
  validateParams(idParamSchema),
  validateQuery(listTasksQuerySchema),
  asyncHandler(async (req, res) => {
    const result = await listProjectTasks(
      req.tenant!.dbName,
      req.params.id as string,
      req.query as unknown as ListTasksQuery,
    );
    res.status(200).json(result);
  }),
);

projectTaskRouter.post(
  '/',
  authenticate,
  requireFlag('tasks'),
  authorize('task:create'),
  validateParams(idParamSchema),
  validateBody(createTaskSchema),
  asyncHandler(async (req, res) => {
    const data = await createTask(
      req.tenant!.dbName,
      req.params.id as string,
      req.body as CreateTaskInput,
      actorFromRequest(req),
    );
    res.status(201).json({ data });
  }),
);

/** Mounted at /api/v1/tasks. */
export const taskRouter = Router();
taskRouter.use(requireTenant);

taskRouter.get(
  '/:id',
  authenticate,
  requireFlag('tasks'),
  authorize('task:read'),
  validateParams(idParamSchema),
  asyncHandler(async (req, res) => {
    const data = await getTask(req.tenant!.dbName, req.params.id as string);
    res.status(200).json({ data });
  }),
);

taskRouter.patch(
  '/:id',
  authenticate,
  requireFlag('tasks'),
  authorize('task:update'),
  validateParams(idParamSchema),
  validateBody(updateTaskSchema),
  asyncHandler(async (req, res) => {
    const data = await updateTask(
      req.tenant!.dbName,
      req.params.id as string,
      req.body as UpdateTaskInput,
    );
    res.status(200).json({ data });
  }),
);

taskRouter.delete(
  '/:id',
  authenticate,
  requireFlag('tasks'),
  authorize('task:delete'),
  validateParams(idParamSchema),
  asyncHandler(async (req, res) => {
    await deleteTask(req.tenant!.dbName, req.params.id as string);
    res.status(204).send();
  }),
);
