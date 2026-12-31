import {
  ALL_CATALOG_PERMISSIONS,
  ERROR_CODES,
  PERMISSION_CATALOG,
  type ApiListMeta,
  type CreateRoleInput,
  type PermissionCatalogGroupDto,
  type RoleDto,
  type UpdateRoleInput,
} from '@tenantos/shared';
import type { MemberDoc, RoleDoc, TenantModels } from '../../db/tenantModels.js';
import { tenantPool } from '../../db/tenantPool.js';
import { AppError } from '../../lib/errors.js';
import { writeTenantAudit, type TenantActor } from '../../lib/tenantAudit.js';

export interface RoleListResult {
  data: RoleDto[];
  meta: ApiListMeta;
}

const ROLE_NOT_FOUND = 'Role not found.';
const WILDCARD_MESSAGE = 'Wildcard permissions are reserved for the system Admin role.';
const SYSTEM_ROLE_MESSAGE = 'System roles cannot be modified or deleted.';

const RESOURCE_LABELS: Record<string, string> = {
  project: 'Projects',
  task: 'Tasks',
  member: 'Members & team',
  role: 'Roles & permissions',
  branding: 'Branding',
  billing: 'Billing & usage',
  featureFlag: 'Feature flags',
  auditLog: 'Audit log',
};

export function listPermissionCatalog(): PermissionCatalogGroupDto[] {
  const groups = new Map<string, PermissionCatalogGroupDto>();
  for (const permission of PERMISSION_CATALOG) {
    let group = groups.get(permission.resource);
    if (!group) {
      group = {
        resource: permission.resource,
        label: RESOURCE_LABELS[permission.resource] ?? permission.resource,
        permissions: [],
      };
      groups.set(permission.resource, group);
    }
    group.permissions.push({
      key: permission.key,
      resource: permission.resource,
      action: permission.action,
      label: permission.label,
    });
  }
  return [...groups.values()];
}

export function roleKeyFromName(name: string): string {
  const normalized = name
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48)
    .replace(/-+$/g, '');
  return normalized || 'custom-role';
}

function assertCustomPermissions(permissions: readonly string[]): void {
  if (permissions.some((permission) => permission.includes('*'))) {
    throw new AppError(422, ERROR_CODES.WILDCARD_NOT_ALLOWED, WILDCARD_MESSAGE, [
      { field: 'permissions', message: WILDCARD_MESSAGE },
    ]);
  }
  const unknown = permissions.filter((permission) => !ALL_CATALOG_PERMISSIONS.has(permission));
  if (unknown.length > 0) {
    throw new AppError(
      422,
      ERROR_CODES.VALIDATION_ERROR,
      'Role permissions must come from the permission catalog.',
      unknown.map((permission) => ({
        field: 'permissions',
        message: `Unknown permission: ${permission}`,
      })),
    );
  }
}

function isDuplicateKeyError(err: unknown): boolean {
  return typeof err === 'object' && err !== null && (err as { code?: unknown }).code === 11000;
}

export function toRoleDto(role: RoleDoc, memberCount: number): RoleDto {
  return {
    id: String(role._id),
    key: role.key,
    name: role.name,
    description: role.description ?? '',
    permissions: [...(role.permissions ?? [])],
    isSystem: Boolean(role.isSystem),
    memberCount,
    createdAt: role.createdAt.toISOString(),
    updatedAt: role.updatedAt.toISOString(),
  };
}

function countMembersByRole(members: readonly MemberDoc[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const member of members) {
    for (const roleId of member.roleIds ?? []) {
      const key = String(roleId);
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
  }
  return counts;
}

async function countMembersForRole(models: TenantModels, roleId: string): Promise<number> {
  const members = await models.Member.find({}).lean<MemberDoc[]>();
  return members.filter((member) =>
    (member.roleIds ?? []).some((id) => String(id) === roleId),
  ).length;
}

export async function listRoles(dbName: string): Promise<RoleListResult> {
  return tenantPool.withTenantDb(dbName, async (models) => {
    const [roles, members] = await Promise.all([
      models.Role.find({})
        .sort({ isSystem: -1, createdAt: 1, _id: 1 })
        .lean<RoleDoc[]>(),
      models.Member.find({}).lean<MemberDoc[]>(),
    ]);
    const counts = countMembersByRole(members);
    const data = roles.map((role) => toRoleDto(role, counts.get(String(role._id)) ?? 0));
    return {
      data,
      meta: {
        page: 1,
        limit: 100,
        total: data.length,
        totalPages: Math.ceil(data.length / 100),
      },
    };
  });
}

export async function createRole(
  dbName: string,
  input: CreateRoleInput,
  actor: TenantActor,
): Promise<RoleDto> {
  assertCustomPermissions(input.permissions);

  return tenantPool.withTenantDb(dbName, async (models) => {
    const key = roleKeyFromName(input.name);
    try {
      const role = await models.Role.create({
        key,
        name: input.name,
        description: input.description ?? '',
        permissions: [...input.permissions],
        isSystem: false,
      });
      const dto = toRoleDto(role.toObject() as RoleDoc, 0);
      await writeTenantAudit(models, {
        actorMemberId: actor.memberId,
        actorEmail: actor.email,
        action: 'role.created',
        entityType: 'role',
        entityId: dto.id,
        summary: `Created custom role ${dto.name} (${dto.key}) with ${dto.permissions.length} permission(s).`,
      });
      return dto;
    } catch (err) {
      if (isDuplicateKeyError(err)) {
        throw new AppError(
          409,
          ERROR_CODES.CONFLICT,
          'A role with that name already exists in this workspace.',
        );
      }
      throw err;
    }
  });
}

export async function updateRole(
  dbName: string,
  roleId: string,
  input: UpdateRoleInput,
  actor: TenantActor,
): Promise<RoleDto> {
  return tenantPool.withTenantDb(dbName, async (models) => {
    const role = await models.Role.findById(roleId).lean<RoleDoc>();
    if (!role) {
      throw new AppError(404, ERROR_CODES.NOT_FOUND, ROLE_NOT_FOUND);
    }
    if (role.isSystem) {
      throw new AppError(409, ERROR_CODES.SYSTEM_ROLE_IMMUTABLE, SYSTEM_ROLE_MESSAGE);
    }
    if (input.permissions !== undefined) {
      assertCustomPermissions(input.permissions);
    }

    const set: Record<string, unknown> = {};
    if (input.name !== undefined) set.name = input.name;
    if (input.description !== undefined) set.description = input.description;
    if (input.permissions !== undefined) set.permissions = [...input.permissions];
    if (Object.keys(set).length === 0) {
      throw new AppError(422, ERROR_CODES.VALIDATION_ERROR, 'At least one field is required.');
    }

    const updated = await models.Role.findOneAndUpdate(
      { _id: role._id, isSystem: false },
      { $set: set },
      { new: true, runValidators: true },
    ).lean<RoleDoc>();
    if (!updated) {
      throw new AppError(404, ERROR_CODES.NOT_FOUND, ROLE_NOT_FOUND);
    }

    const memberCount = await countMembersForRole(models, String(updated._id));
    await writeTenantAudit(models, {
      actorMemberId: actor.memberId,
      actorEmail: actor.email,
      action: 'role.updated',
      entityType: 'role',
      entityId: String(updated._id),
      summary: `Updated custom role ${updated.name} (${updated.key}) with ${updated.permissions.length} permission(s).`,
    });
    return toRoleDto(updated, memberCount);
  });
}

export async function deleteRole(
  dbName: string,
  roleId: string,
  actor: TenantActor,
): Promise<void> {
  await tenantPool.withTenantDb(dbName, async (models) => {
    const role = await models.Role.findById(roleId).lean<RoleDoc>();
    if (!role) {
      throw new AppError(404, ERROR_CODES.NOT_FOUND, ROLE_NOT_FOUND);
    }
    if (role.isSystem) {
      throw new AppError(409, ERROR_CODES.SYSTEM_ROLE_IMMUTABLE, SYSTEM_ROLE_MESSAGE);
    }

    const [members, invites] = await Promise.all([
      models.Member.find({}).lean<MemberDoc[]>(),
      models.Invite.find({}).lean(),
    ]);
    const assignedToMember = members.some((member) =>
      (member.roleIds ?? []).some((id) => String(id) === String(role._id)),
    );
    const assignedToPendingInvite = invites.some(
      (invite) =>
        !invite.acceptedAt &&
        (invite.roleIds ?? []).some((id) => String(id) === String(role._id)),
    );
    if (assignedToMember || assignedToPendingInvite) {
      throw new AppError(
        409,
        ERROR_CODES.ROLE_IN_USE,
        'This role is still assigned to team members or pending invites.',
      );
    }

    await models.Role.deleteOne({ _id: role._id });
    await writeTenantAudit(models, {
      actorMemberId: actor.memberId,
      actorEmail: actor.email,
      action: 'role.deleted',
      entityType: 'role',
      entityId: String(role._id),
      summary: `Deleted custom role ${role.name} (${role.key}).`,
    });
  });
}
