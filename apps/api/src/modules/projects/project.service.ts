import {
  ERROR_CODES,
  type ApiListMeta,
  type CreateProjectInput,
  type ListProjectsQuery,
  type ProjectDto,
  type UpdateProjectInput,
} from '@tenantos/shared';
import type { FilterQuery } from 'mongoose';
import type { ProjectDoc } from '../../db/tenantModels.js';
import { tenantPool } from '../../db/tenantPool.js';
import { AppError } from '../../lib/errors.js';
import { writeTenantAudit, type TenantActor } from '../../lib/tenantAudit.js';

export interface ProjectListResult {
  data: ProjectDto[];
  meta: ApiListMeta;
}

const NOT_FOUND_MESSAGE = 'Project not found.';

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function isDuplicateKeyError(err: unknown): boolean {
  return typeof err === 'object' && err !== null && (err as { code?: unknown }).code === 11000;
}

export function toProjectDto(project: ProjectDoc): ProjectDto {
  return {
    id: String(project._id),
    key: project.key,
    name: project.name,
    description: project.description ?? '',
    status: project.status,
    createdByMemberId: String(project.createdByMemberId),
    createdAt: project.createdAt.toISOString(),
    updatedAt: project.updatedAt.toISOString(),
  };
}

export async function listProjects(
  dbName: string,
  query: ListProjectsQuery,
): Promise<ProjectListResult> {
  return tenantPool.withTenantDb(dbName, async (models) => {
    const filter: FilterQuery<ProjectDoc> = {};
    if (query.status) filter.status = query.status;
    if (query.q) {
      const pattern = new RegExp(escapeRegex(query.q), 'i');
      filter.$or = [{ name: pattern }, { key: pattern }, { description: pattern }];
    }

    const skip = (query.page - 1) * query.limit;
    const [total, projects] = await Promise.all([
      models.Project.countDocuments(filter),
      models.Project.find(filter)
        .sort({ updatedAt: -1, _id: -1 })
        .skip(skip)
        .limit(query.limit)
        .lean<ProjectDoc[]>(),
    ]);

    return {
      data: projects.map(toProjectDto),
      meta: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages: Math.ceil(total / query.limit),
      },
    };
  });
}

export async function createProject(
  dbName: string,
  input: CreateProjectInput,
  actor: TenantActor,
): Promise<ProjectDto> {
  return tenantPool.withTenantDb(dbName, async (models) => {
    try {
      const project = await models.Project.create({
        key: input.key,
        name: input.name,
        description: input.description ?? '',
        status: 'active',
        taskSeq: 0,
        createdByMemberId: actor.memberId,
      });
      return toProjectDto(project.toObject() as ProjectDoc);
    } catch (err) {
      if (isDuplicateKeyError(err)) {
        throw new AppError(
          409,
          ERROR_CODES.CONFLICT,
          'A project with that key already exists in this workspace.',
        );
      }
      throw err;
    }
  });
}

export async function getProject(dbName: string, projectId: string): Promise<ProjectDto> {
  return tenantPool.withTenantDb(dbName, async (models) => {
    const project = await models.Project.findById(projectId).lean<ProjectDoc>();
    if (!project) {
      throw new AppError(404, ERROR_CODES.NOT_FOUND, NOT_FOUND_MESSAGE);
    }
    return toProjectDto(project);
  });
}

export async function updateProject(
  dbName: string,
  projectId: string,
  input: UpdateProjectInput,
): Promise<ProjectDto> {
  return tenantPool.withTenantDb(dbName, async (models) => {
    const set: Record<string, unknown> = {};
    if (input.name !== undefined) set.name = input.name;
    if (input.description !== undefined) set.description = input.description;
    if (input.status !== undefined) set.status = input.status;

    if (Object.keys(set).length === 0) {
      throw new AppError(422, ERROR_CODES.VALIDATION_ERROR, 'At least one field is required.');
    }

    const project = await models.Project.findOneAndUpdate(
      { _id: projectId },
      { $set: set },
      { new: true, runValidators: true },
    ).lean<ProjectDoc>();
    if (!project) {
      throw new AppError(404, ERROR_CODES.NOT_FOUND, NOT_FOUND_MESSAGE);
    }
    return toProjectDto(project);
  });
}

export async function deleteProject(
  dbName: string,
  projectId: string,
  actor: TenantActor,
): Promise<void> {
  await tenantPool.withTenantDb(dbName, async (models) => {
    const project = await models.Project.findOneAndDelete({ _id: projectId }).lean<ProjectDoc>();
    if (!project) {
      throw new AppError(404, ERROR_CODES.NOT_FOUND, NOT_FOUND_MESSAGE);
    }

    const deletedTasks = await models.Task.deleteMany({ projectId: project._id });
    await writeTenantAudit(models, {
      actorMemberId: actor.memberId,
      actorEmail: actor.email,
      action: 'project.deleted',
      entityType: 'project',
      entityId: String(project._id),
      summary: `Deleted project ${project.key} (${project.name}) and ${deletedTasks.deletedCount ?? 0} task(s).`,
    });
  });
}
