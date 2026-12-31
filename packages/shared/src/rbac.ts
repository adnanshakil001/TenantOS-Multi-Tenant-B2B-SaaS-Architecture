import { z } from 'zod';
import { objectIdSchema } from './domain.js';
import type { Permission } from './permissions.js';
import type { AuthRoleSummary } from './schemas.js';

export const MEMBER_STATUSES = ['active', 'suspended'] as const;
export type MemberStatus = (typeof MEMBER_STATUSES)[number];

const roleNameSchema = z
  .string()
  .trim()
  .min(2, 'Role name must be at least 2 characters')
  .max(40, 'Role name must be at most 40 characters');

const roleDescriptionSchema = z
  .string()
  .trim()
  .max(280, 'Role description must be at most 280 characters');

const rolePermissionsSchema = z
  .array(
    z
      .string()
      .trim()
      .min(1, 'Permission cannot be empty')
      .max(64, 'Permission must be at most 64 characters'),
  )
  .min(1, 'At least one permission is required')
  .max(100, 'At most 100 permissions are allowed')
  .transform((values) => [...new Set(values)]);

export const createRoleSchema = z
  .object({
    name: roleNameSchema,
    description: roleDescriptionSchema.optional(),
    permissions: rolePermissionsSchema,
  })
  .strict();

export type CreateRoleInput = z.infer<typeof createRoleSchema>;

export const updateRoleSchema = z
  .object({
    name: roleNameSchema.optional(),
    description: roleDescriptionSchema.optional(),
    permissions: rolePermissionsSchema.optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, 'At least one field is required');

export type UpdateRoleInput = z.infer<typeof updateRoleSchema>;

const memberRoleIdsSchema = z
  .array(objectIdSchema)
  .min(1, 'At least one role is required')
  .max(50, 'At most 50 roles are allowed')
  .transform((values) => [...new Set(values)]);

export const updateMemberSchema = z
  .object({
    roleIds: memberRoleIdsSchema.optional(),
    status: z.enum(MEMBER_STATUSES).optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, 'At least one field is required');

export type UpdateMemberInput = z.infer<typeof updateMemberSchema>;

const queryPageSchema = z.preprocess(
  (value) => (value === '' || value === undefined ? 1 : value),
  z.coerce.number().int('Page must be a whole number').min(1, 'Page must be at least 1'),
);

const queryLimitSchema = z.preprocess(
  (value) => (value === '' || value === undefined ? 20 : value),
  z.coerce
    .number()
    .int('Limit must be a whole number')
    .min(1, 'Limit must be at least 1')
    .max(100, 'Limit must be at most 100'),
);

export const listMembersQuerySchema = z
  .object({
    page: queryPageSchema,
    limit: queryLimitSchema,
  })
  .strict();

export type ListMembersQuery = z.infer<typeof listMembersQuerySchema>;

export interface RoleDto {
  id: string;
  key: string;
  name: string;
  description: string;
  permissions: string[];
  isSystem: boolean;
  memberCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface PermissionCatalogItemDto {
  key: Permission;
  resource: string;
  action: string;
  label: string;
}

export interface PermissionCatalogGroupDto {
  resource: string;
  label: string;
  permissions: PermissionCatalogItemDto[];
}

export interface MemberDto {
  id: string;
  email: string;
  name: string;
  roleIds: string[];
  roles: AuthRoleSummary[];
  status: MemberStatus;
  lastLoginAt?: string;
  joinedAt: string;
  updatedAt: string;
}
