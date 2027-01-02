import { z } from 'zod';
import { objectIdSchema } from './domain.js';
import type { AuthRoleSummary, AuthTenant, AuthUser } from './schemas.js';

export const INVITE_TTL_DAYS = 7;

export const createInviteSchema = z
  .object({
    email: z.string().trim().toLowerCase().email('Valid email is required').max(120),
    roleIds: z
      .array(objectIdSchema)
      .min(1, 'At least one role is required')
      .max(50, 'At most 50 roles are allowed')
      .transform((values) => [...new Set(values)]),
  })
  .strict();

export type CreateInviteInput = z.infer<typeof createInviteSchema>;

const optionalInviteeNameSchema = z.preprocess(
  (value) => (typeof value === 'string' && value.trim() === '' ? undefined : value),
  z
    .string()
    .trim()
    .min(2, 'Name must be at least 2 characters')
    .max(80, 'Name must be at most 80 characters')
    .optional(),
);

export const acceptInviteSchema = z
  .object({
    token: z
      .string()
      .trim()
      .min(1, 'Invite token is required')
      .max(512, 'Invite token is too long'),
    name: optionalInviteeNameSchema,
    password: z
      .string()
      .min(8, 'Password must be at least 8 characters')
      .max(72, 'Password must be at most 72 characters'),
  })
  .strict();

export type AcceptInviteInput = z.infer<typeof acceptInviteSchema>;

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

export const listInvitesQuerySchema = z
  .object({
    page: queryPageSchema,
    limit: queryLimitSchema,
  })
  .strict();

export type ListInvitesQuery = z.infer<typeof listInvitesQuerySchema>;

export interface InviteDto {
  id: string;
  email: string;
  roleIds: string[];
  roles: AuthRoleSummary[];
  status: 'pending';
  invitedByMemberId: string;
  expiresAt: string;
  createdAt: string;
}

export interface CreateInviteResponse {
  inviteId: string;
  token: string;
  expiresAt: string;
}

export interface AcceptInviteResponse {
  user: AuthUser;
  tenant: AuthTenant;
  member: {
    id: string;
    email: string;
    name: string;
  };
}
