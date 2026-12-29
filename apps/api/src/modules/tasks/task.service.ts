import {
  ERROR_CODES,
  type ApiListMeta,
  type CreateTaskInput,
  type ListTasksQuery,
  type TaskDto,
  type UpdateTaskInput,
} from '@tenantos/shared';
import type { FilterQuery } from 'mongoose';
import type { MemberDoc, ProjectDoc, TaskDoc, TenantModels } from '../../db/tenantModels.js';
import { tenantPool } from '../../db/tenantPool.js';
import { AppError } from '../../lib/errors.js';
import type { TenantActor } from '../../lib/tenantAudit.js';

export interface TaskListResult {
  data: TaskDto[];
  meta: ApiListMeta;
}

const PROJECT_NOT_FOUND = 'Project not found.';
const TASK_NOT_FOUND = 'Task not found.';
const ASSIGNEE_INVALID = 'Assignee must be an active member of this workspace.';

export function toTaskDto(task: TaskDoc): TaskDto {
  return {
    id: String(task._id),
    projectId: String(task.projectId),
    number: task.number,
    title: task.title,
    description: task.description ?? '',
    status: task.status,
    priority: task.priority,
    ...(task.assigneeMemberId ? { assigneeMemberId: String(task.assigneeMemberId) } : {}),
    reporterMemberId: String(task.reporterMemberId),
    labels: task.labels ?? [],
    ...(task.dueDate ? { dueDate: task.dueDate.toISOString() } : {}),
    createdAt: task.createdAt.toISOString(),
    updatedAt: task.updatedAt.toISOString(),
  };
}

async function findProjectOrThrow(models: TenantModels, projectId: string): Promise<ProjectDoc> {
  const project = await models.Project.findById(projectId).lean<ProjectDoc>();
  if (!project) {
    throw new AppError(404, ERROR_CODES.NOT_FOUND, PROJECT_NOT_FOUND);
  }
  return project;
}

async function assertActiveAssignee(models: TenantModels, memberId: string): Promise<void> {
  const member = await models.Member.findOne({ _id: memberId, status: 'active' }).lean<MemberDoc>();
  if (!member) {
    throw new AppError(422, ERROR_CODES.VALIDATION_ERROR, ASSIGNEE_INVALID, [
      { field: 'assigneeMemberId', message: ASSIGNEE_INVALID },
    ]);
  }
}

export async function listProjectTasks(
  dbName: string,
  projectId: string,
  query: ListTasksQuery,
): Promise<TaskListResult> {
  return tenantPool.withTenantDb(dbName, async (models) => {
    const project = await findProjectOrThrow(models, projectId);

    const filter: FilterQuery<TaskDoc> = { projectId: project._id };
    if (query.status) filter.status = query.status;
    if (query.priority) filter.priority = query.priority;
    if (query.assignee) filter.assigneeMemberId = query.assignee;

    const skip = (query.page - 1) * query.limit;
    const [total, tasks] = await Promise.all([
      models.Task.countDocuments(filter),
      models.Task.find(filter)
        .sort({ number: 1 })
        .skip(skip)
        .limit(query.limit)
        .lean<TaskDoc[]>(),
    ]);

    return {
      data: tasks.map(toTaskDto),
      meta: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages: Math.ceil(total / query.limit),
      },
    };
  });
}

export async function createTask(
  dbName: string,
  projectId: string,
  input: CreateTaskInput,
  actor: TenantActor,
): Promise<TaskDto> {
  return tenantPool.withTenantDb(dbName, async (models) => {
    await findProjectOrThrow(models, projectId);
    if (input.assigneeMemberId) {
      await assertActiveAssignee(models, input.assigneeMemberId);
    }

    // Atomic slot allocation: concurrent creates receive distinct per-project numbers.
    const project = await models.Project.findOneAndUpdate(
      { _id: projectId },
      { $inc: { taskSeq: 1 } },
      { new: true },
    ).lean<ProjectDoc>();
    if (!project) {
      throw new AppError(404, ERROR_CODES.NOT_FOUND, PROJECT_NOT_FOUND);
    }

    const number = project.taskSeq;
    try {
      const task = await models.Task.create({
        projectId: project._id,
        number,
        title: input.title,
        description: input.description ?? '',
        status: input.status ?? 'todo',
        priority: input.priority ?? 'medium',
        ...(input.assigneeMemberId ? { assigneeMemberId: input.assigneeMemberId } : {}),
        reporterMemberId: actor.memberId,
        labels: input.labels ?? [],
        ...(input.dueDate ? { dueDate: new Date(input.dueDate) } : {}),
      });
      return toTaskDto(task.toObject() as TaskDoc);
    } catch (err) {
      // Reclaim the slot only when no later create has allocated past it.
      await models.Project.updateOne(
        { _id: project._id, taskSeq: number },
        { $inc: { taskSeq: -1 } },
      );
      throw err;
    }
  });
}

export async function getTask(dbName: string, taskId: string): Promise<TaskDto> {
  return tenantPool.withTenantDb(dbName, async (models) => {
    const task = await models.Task.findById(taskId).lean<TaskDoc>();
    if (!task) {
      throw new AppError(404, ERROR_CODES.NOT_FOUND, TASK_NOT_FOUND);
    }
    return toTaskDto(task);
  });
}

export async function updateTask(
  dbName: string,
  taskId: string,
  input: UpdateTaskInput,
): Promise<TaskDto> {
  return tenantPool.withTenantDb(dbName, async (models) => {
    if (typeof input.assigneeMemberId === 'string') {
      await assertActiveAssignee(models, input.assigneeMemberId);
    }

    const set: Record<string, unknown> = {};
    const unset: Record<string, 1> = {};
    if (input.title !== undefined) set.title = input.title;
    if (input.description !== undefined) set.description = input.description;
    if (input.status !== undefined) set.status = input.status;
    if (input.priority !== undefined) set.priority = input.priority;
    if (input.labels !== undefined) set.labels = input.labels;
    if (input.assigneeMemberId === null) {
      unset.assigneeMemberId = 1;
    } else if (input.assigneeMemberId !== undefined) {
      set.assigneeMemberId = input.assigneeMemberId;
    }
    if (input.dueDate === null) {
      unset.dueDate = 1;
    } else if (input.dueDate !== undefined) {
      set.dueDate = new Date(input.dueDate);
    }

    const update: Record<string, unknown> = {};
    if (Object.keys(set).length > 0) update.$set = set;
    if (Object.keys(unset).length > 0) update.$unset = unset;

    if (Object.keys(update).length === 0) {
      const existing = await models.Task.findById(taskId).lean<TaskDoc>();
      if (!existing) throw new AppError(404, ERROR_CODES.NOT_FOUND, TASK_NOT_FOUND);
      return toTaskDto(existing);
    }

    const task = await models.Task.findOneAndUpdate({ _id: taskId }, update, {
      new: true,
      runValidators: true,
    }).lean<TaskDoc>();
    if (!task) {
      throw new AppError(404, ERROR_CODES.NOT_FOUND, TASK_NOT_FOUND);
    }
    return toTaskDto(task);
  });
}

export async function deleteTask(dbName: string, taskId: string): Promise<void> {
  await tenantPool.withTenantDb(dbName, async (models) => {
    const task = await models.Task.findOneAndDelete({ _id: taskId }).lean<TaskDoc>();
    if (!task) {
      throw new AppError(404, ERROR_CODES.NOT_FOUND, TASK_NOT_FOUND);
    }
  });
}
