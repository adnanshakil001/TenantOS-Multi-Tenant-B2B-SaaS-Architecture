import type { Types } from 'mongoose';
import type { RoleDoc, TenantModels } from '../../db/tenantModels.js';

export interface MemberRoleSummary {
  id: string;
  key: string;
  name: string;
}

/**
 * Global `sanitizeFilter` breaks `$in` in normal Mongoose queries; the per-tenant role
 * collection is small, so resolve role ids in JS instead.
 */
export async function loadMemberRoles(
  models: TenantModels,
  roleIds: readonly Types.ObjectId[] | readonly string[],
): Promise<RoleDoc[]> {
  const roles = await models.Role.find({}).lean<RoleDoc[]>();
  const wanted = new Set(roleIds.map((id) => String(id)));
  return roles.filter((role) => wanted.has(String(role._id)));
}

export function expandPermissions(roles: readonly RoleDoc[]): string[] {
  const granted = new Set<string>();
  for (const role of roles) {
    for (const permission of role.permissions) {
      granted.add(permission);
    }
  }
  if (granted.has('*:*')) return ['*:*'];
  return [...granted].sort();
}

export function toRoleSummaries(roles: readonly RoleDoc[]): MemberRoleSummary[] {
  return roles.map((role) => ({ id: String(role._id), key: role.key, name: role.name }));
}
