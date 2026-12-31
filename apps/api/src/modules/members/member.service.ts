import {
  ERROR_CODES,
  type ApiListMeta,
  type AuthRoleSummary,
  type ListMembersQuery,
  type MemberDto,
  type UpdateMemberInput,
} from '@tenantos/shared';
import type { MemberDoc, RoleDoc } from '../../db/tenantModels.js';
import { tenantPool } from '../../db/tenantPool.js';
import { AppError } from '../../lib/errors.js';
import { writeTenantAudit, type TenantActor } from '../../lib/tenantAudit.js';

export interface MemberListResult {
  data: MemberDto[];
  meta: ApiListMeta;
}

const MEMBER_NOT_FOUND = 'Member not found.';
const LAST_ADMIN_MESSAGE = 'At least one active admin is required in this workspace.';

function buildRoleMap(roles: readonly RoleDoc[]): Map<string, RoleDoc> {
  const map = new Map<string, RoleDoc>();
  for (const role of roles) {
    map.set(String(role._id), role);
  }
  return map;
}

function isWildcardRole(role: RoleDoc | undefined): boolean {
  return Boolean(role?.permissions?.includes('*:*'));
}

function holdsWildcard(roleIds: readonly string[], roleMap: Map<string, RoleDoc>): boolean {
  return roleIds.some((roleId) => isWildcardRole(roleMap.get(roleId)));
}

function isActiveWildcardMember(member: MemberDoc, roleMap: Map<string, RoleDoc>): boolean {
  return member.status === 'active' && holdsWildcard((member.roleIds ?? []).map(String), roleMap);
}

function roleSummaries(member: MemberDoc, roleMap: Map<string, RoleDoc>): AuthRoleSummary[] {
  const summaries: AuthRoleSummary[] = [];
  for (const roleId of member.roleIds ?? []) {
    const role = roleMap.get(String(roleId));
    if (role) {
      summaries.push({ id: String(role._id), key: role.key, name: role.name });
    }
  }
  return summaries;
}

export function toMemberDto(member: MemberDoc, roleMap: Map<string, RoleDoc>): MemberDto {
  return {
    id: String(member._id),
    email: member.email,
    name: member.name,
    roleIds: (member.roleIds ?? []).map(String),
    roles: roleSummaries(member, roleMap),
    status: member.status,
    ...(member.lastLoginAt ? { lastLoginAt: member.lastLoginAt.toISOString() } : {}),
    joinedAt: member.joinedAt.toISOString(),
    updatedAt: member.updatedAt.toISOString(),
  };
}

function assertRolesExist(roleMap: Map<string, RoleDoc>, roleIds: readonly string[]) {
  const missing = roleIds.filter((roleId) => !roleMap.has(roleId));
  if (missing.length > 0) {
    throw new AppError(
      422,
      ERROR_CODES.VALIDATION_ERROR,
      'One or more roles do not exist in this workspace.',
      missing.map((roleId) => ({ field: 'roleIds', message: `Unknown role: ${roleId}` })),
    );
  }
}

function countOtherActiveAdmins(
  members: readonly MemberDoc[],
  targetMemberId: string,
  roleMap: Map<string, RoleDoc>,
): number {
  return members.filter(
    (member) =>
      String(member._id) !== targetMemberId && isActiveWildcardMember(member, roleMap),
  ).length;
}

export async function listMembers(
  dbName: string,
  query: ListMembersQuery,
): Promise<MemberListResult> {
  return tenantPool.withTenantDb(dbName, async (models) => {
    const skip = (query.page - 1) * query.limit;
    const [total, members, roles] = await Promise.all([
      models.Member.countDocuments({}),
      models.Member.find({})
        .sort({ joinedAt: 1, _id: 1 })
        .skip(skip)
        .limit(query.limit)
        .lean<MemberDoc[]>(),
      models.Role.find({}).lean<RoleDoc[]>(),
    ]);
    const roleMap = buildRoleMap(roles);
    return {
      data: members.map((member) => toMemberDto(member, roleMap)),
      meta: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages: Math.ceil(total / query.limit),
      },
    };
  });
}

export async function updateMember(
  dbName: string,
  memberId: string,
  input: UpdateMemberInput,
  actor: TenantActor,
): Promise<MemberDto> {
  return tenantPool.withTenantDb(dbName, async (models) => {
    const [member, roles, members] = await Promise.all([
      models.Member.findById(memberId).lean<MemberDoc>(),
      models.Role.find({}).lean<RoleDoc[]>(),
      models.Member.find({}).lean<MemberDoc[]>(),
    ]);
    if (!member) {
      throw new AppError(404, ERROR_CODES.NOT_FOUND, MEMBER_NOT_FOUND);
    }

    const roleMap = buildRoleMap(roles);
    const currentRoleIds = (member.roleIds ?? []).map(String);
    let nextRoleIds = currentRoleIds;
    if (input.roleIds !== undefined) {
      assertRolesExist(roleMap, input.roleIds);
      nextRoleIds = [...new Set(input.roleIds)];
    }
    const nextStatus = input.status ?? member.status;

    const wasActiveAdmin = isActiveWildcardMember(member, roleMap);
    const willBeActiveAdmin =
      nextStatus === 'active' && holdsWildcard(nextRoleIds, roleMap);
    if (wasActiveAdmin && !willBeActiveAdmin) {
      if (countOtherActiveAdmins(members, String(member._id), roleMap) === 0) {
        throw new AppError(409, ERROR_CODES.LAST_ADMIN_REQUIRED, LAST_ADMIN_MESSAGE);
      }
    }

    const isSelf = String(member._id) === String(actor.memberId);
    if (isSelf) {
      if (member.status === 'active' && nextStatus === 'suspended') {
        throw new AppError(409, ERROR_CODES.CONFLICT, 'You cannot suspend your own membership.');
      }
      if (wasActiveAdmin && !willBeActiveAdmin) {
        throw new AppError(
          409,
          ERROR_CODES.CONFLICT,
          'You cannot remove admin access from your own membership.',
        );
      }
    }

    const set: Record<string, unknown> = {};
    if (input.roleIds !== undefined) set.roleIds = nextRoleIds;
    if (input.status !== undefined) set.status = nextStatus;

    const updated = await models.Member.findOneAndUpdate(
      { _id: member._id },
      { $set: set, $inc: { tokenVersion: 1 } },
      { new: true, runValidators: true },
    ).lean<MemberDoc>();
    if (!updated) {
      throw new AppError(404, ERROR_CODES.NOT_FOUND, MEMBER_NOT_FOUND);
    }

    const roleKeys = nextRoleIds
      .map((roleId) => roleMap.get(roleId)?.key)
      .filter((key): key is string => Boolean(key))
      .join(', ');
    await writeTenantAudit(models, {
      actorMemberId: actor.memberId,
      actorEmail: actor.email,
      action: 'member.updated',
      entityType: 'member',
      entityId: String(updated._id),
      summary: `Updated member ${updated.email} (roles: ${roleKeys || 'none'}; status: ${updated.status}).`,
    });

    return toMemberDto(updated, roleMap);
  });
}

export async function deleteMember(
  dbName: string,
  memberId: string,
  actor: TenantActor,
): Promise<void> {
  await tenantPool.withTenantDb(dbName, async (models) => {
    const [member, roles, members] = await Promise.all([
      models.Member.findById(memberId).lean<MemberDoc>(),
      models.Role.find({}).lean<RoleDoc[]>(),
      models.Member.find({}).lean<MemberDoc[]>(),
    ]);
    if (!member) {
      throw new AppError(404, ERROR_CODES.NOT_FOUND, MEMBER_NOT_FOUND);
    }

    const roleMap = buildRoleMap(roles);
    if (isActiveWildcardMember(member, roleMap)) {
      if (countOtherActiveAdmins(members, String(member._id), roleMap) === 0) {
        throw new AppError(409, ERROR_CODES.LAST_ADMIN_REQUIRED, LAST_ADMIN_MESSAGE);
      }
    }
    if (String(member._id) === String(actor.memberId)) {
      throw new AppError(409, ERROR_CODES.CONFLICT, 'You cannot remove your own membership.');
    }

    await models.Member.deleteOne({ _id: member._id });
    await writeTenantAudit(models, {
      actorMemberId: actor.memberId,
      actorEmail: actor.email,
      action: 'member.deleted',
      entityType: 'member',
      entityId: String(member._id),
      summary: `Removed member ${member.email} (${member.name}).`,
    });
  });
}
