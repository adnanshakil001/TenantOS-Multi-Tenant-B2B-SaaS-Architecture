import {
  ERROR_CODES,
  INVITE_TTL_DAYS,
  hasPermission,
  type AcceptInviteInput,
  type AcceptInviteResponse,
  type ApiListMeta,
  type AuthRoleSummary,
  type CreateInviteInput,
  type CreateInviteResponse,
  type InviteDto,
  type ListInvitesQuery,
} from '@tenantos/shared';
import { getMasterModels } from '../../db/master.js';
import type { TenantDoc, UserDoc } from '../../db/masterModels.js';
import type { InviteDoc, MemberDoc, RoleDoc } from '../../db/tenantModels.js';
import { tenantPool } from '../../db/tenantPool.js';
import { AppError } from '../../lib/errors.js';
import { hashPassword, verifyPassword } from '../../lib/password.js';
import { writeTenantAudit, type TenantActor } from '../../lib/tenantAudit.js';
import { generateInviteToken, hashToken } from '../../lib/tokens.js';

export interface InviteListResult {
  data: InviteDto[];
  meta: ApiListMeta;
}

const INVITE_TTL_MS = INVITE_TTL_DAYS * 86_400_000;

const INVITE_NOT_FOUND = 'Invite not found.';
const INVITE_INVALID_MESSAGE = 'This invite link is invalid or has expired.';
const INVITE_PENDING_MESSAGE = 'An invite is already pending for that email.';
const ALREADY_MEMBER_MESSAGE = 'That email is already a member of this workspace.';
const EMAIL_IN_USE_MESSAGE =
  'That email already has an account. Enter its existing password to accept this invite.';
const ROLE_ESCALATION_MESSAGE = 'You cannot assign roles with permissions you do not have.';

function buildRoleMap(roles: readonly RoleDoc[]): Map<string, RoleDoc> {
  const map = new Map<string, RoleDoc>();
  for (const role of roles) {
    map.set(String(role._id), role);
  }
  return map;
}

function isDuplicateKeyError(err: unknown): boolean {
  return typeof err === 'object' && err !== null && (err as { code?: unknown }).code === 11000;
}

function assertRolesExist(roleMap: Map<string, RoleDoc>, roleIds: readonly string[]): void {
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

/**
 * An inviter may only grant permissions they already hold themselves, so a
 * member manager cannot invite a new Admin or otherwise escalate privileges.
 */
function assertCanGrantRoles(
  actor: TenantActor,
  roleIds: readonly string[],
  roleMap: Map<string, RoleDoc>,
): void {
  for (const roleId of roleIds) {
    const role = roleMap.get(roleId);
    if (!role) continue;
    const exceeds = (role.permissions ?? []).some(
      (permission) => !hasPermission(actor.permissions, permission),
    );
    if (exceeds) {
      throw new AppError(403, ERROR_CODES.FORBIDDEN, ROLE_ESCALATION_MESSAGE, [
        {
          field: 'roleIds',
          message: `Role ${role.name} includes permissions you do not have.`,
        },
      ]);
    }
  }
}

function roleSummaries(invite: InviteDoc, roleMap: Map<string, RoleDoc>): AuthRoleSummary[] {
  const summaries: AuthRoleSummary[] = [];
  for (const roleId of invite.roleIds ?? []) {
    const role = roleMap.get(String(roleId));
    if (role) {
      summaries.push({ id: String(role._id), key: role.key, name: role.name });
    }
  }
  return summaries;
}

export function toInviteDto(invite: InviteDoc, roleMap: Map<string, RoleDoc>): InviteDto {
  return {
    id: String(invite._id),
    email: invite.email,
    roleIds: (invite.roleIds ?? []).map(String),
    roles: roleSummaries(invite, roleMap),
    status: 'pending',
    invitedByMemberId: String(invite.invitedByMemberId),
    expiresAt: invite.expiresAt.toISOString(),
    createdAt: invite.createdAt.toISOString(),
  };
}

export async function listInvites(
  dbName: string,
  query: ListInvitesQuery,
): Promise<InviteListResult> {
  return tenantPool.withTenantDb(dbName, async (models) => {
    const [invites, roles] = await Promise.all([
      models.Invite.find({}).lean<InviteDoc[]>(),
      models.Role.find({}).lean<RoleDoc[]>(),
    ]);
    const now = Date.now();
    const pending = invites
      .filter((invite) => !invite.acceptedAt && invite.expiresAt.getTime() > now)
      .sort(
        (a, b) =>
          b.createdAt.getTime() - a.createdAt.getTime() ||
          String(b._id).localeCompare(String(a._id)),
      );
    const roleMap = buildRoleMap(roles);
    const total = pending.length;
    const skip = (query.page - 1) * query.limit;
    return {
      data: pending.slice(skip, skip + query.limit).map((invite) => toInviteDto(invite, roleMap)),
      meta: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages: Math.ceil(total / query.limit),
      },
    };
  });
}

export async function createInvite(
  dbName: string,
  input: CreateInviteInput,
  actor: TenantActor,
): Promise<CreateInviteResponse> {
  return tenantPool.withTenantDb(dbName, async (models) => {
    const [roles, existingMember, emailInvites] = await Promise.all([
      models.Role.find({}).lean<RoleDoc[]>(),
      models.Member.findOne({ email: input.email }).lean<MemberDoc>(),
      models.Invite.find({ email: input.email }).lean<InviteDoc[]>(),
    ]);
    const roleMap = buildRoleMap(roles);
    assertRolesExist(roleMap, input.roleIds);
    assertCanGrantRoles(actor, input.roleIds, roleMap);

    if (existingMember) {
      throw new AppError(409, ERROR_CODES.ALREADY_MEMBER, ALREADY_MEMBER_MESSAGE);
    }
    const now = Date.now();
    const hasPending = emailInvites.some(
      (invite) => !invite.acceptedAt && invite.expiresAt.getTime() > now,
    );
    if (hasPending) {
      throw new AppError(409, ERROR_CODES.INVITE_PENDING, INVITE_PENDING_MESSAGE);
    }

    const token = generateInviteToken();
    const expiresAt = new Date(now + INVITE_TTL_MS);
    const invite = await models.Invite.create({
      email: input.email,
      roleIds: input.roleIds,
      tokenHash: token.hash,
      invitedByMemberId: actor.memberId,
      expiresAt,
    });

    const roleKeys = input.roleIds
      .map((roleId) => roleMap.get(roleId)?.key)
      .filter((key): key is string => Boolean(key))
      .join(', ');
    await writeTenantAudit(models, {
      actorMemberId: actor.memberId,
      actorEmail: actor.email,
      action: 'invite.created',
      entityType: 'invite',
      entityId: String(invite._id),
      summary: `Invited ${invite.email} with role(s): ${roleKeys || 'none'}.`,
    });

    return {
      inviteId: String(invite._id),
      token: token.raw,
      expiresAt: expiresAt.toISOString(),
    };
  });
}

export async function revokeInvite(
  dbName: string,
  inviteId: string,
  actor: TenantActor,
): Promise<void> {
  await tenantPool.withTenantDb(dbName, async (models) => {
    const invite = await models.Invite.findById(inviteId).lean<InviteDoc>();
    if (!invite) {
      throw new AppError(404, ERROR_CODES.NOT_FOUND, INVITE_NOT_FOUND);
    }
    if (invite.acceptedAt) {
      throw new AppError(409, ERROR_CODES.CONFLICT, 'Accepted invites cannot be revoked.');
    }

    await models.Invite.deleteOne({ _id: invite._id });
    await writeTenantAudit(models, {
      actorMemberId: actor.memberId,
      actorEmail: actor.email,
      action: 'invite.revoked',
      entityType: 'invite',
      entityId: String(invite._id),
      summary: `Revoked invite for ${invite.email}.`,
    });
  });
}

export async function acceptInvite(
  tenant: TenantDoc,
  input: AcceptInviteInput,
): Promise<AcceptInviteResponse> {
  const { User } = getMasterModels();
  const tokenHash = hashToken(input.token);
  const now = new Date();

  return tenantPool.withTenantDb(tenant.dbName, async (models) => {
    const invite = await models.Invite.findOne({ tokenHash }).lean<InviteDoc>();
    if (!invite || invite.acceptedAt || invite.expiresAt.getTime() <= now.getTime()) {
      throw new AppError(400, ERROR_CODES.INVITE_INVALID, INVITE_INVALID_MESSAGE);
    }

    const existingMember = await models.Member.findOne({ email: invite.email }).lean<MemberDoc>();
    if (existingMember) {
      throw new AppError(409, ERROR_CODES.ALREADY_MEMBER, ALREADY_MEMBER_MESSAGE);
    }

    const roles = await models.Role.find({}).lean<RoleDoc[]>();
    const roleMap = buildRoleMap(roles);
    const missingRole = (invite.roleIds ?? [])
      .map(String)
      .find((roleId) => !roleMap.has(roleId));
    if (missingRole) {
      throw new AppError(400, ERROR_CODES.INVITE_INVALID, INVITE_INVALID_MESSAGE);
    }

    let user: UserDoc | null = await User.findOne({ email: invite.email }).lean<UserDoc>();
    let passwordHash: string | null = null;
    if (user) {
      const passwordMatches = await verifyPassword(input.password, user.passwordHash);
      if (!passwordMatches) {
        throw new AppError(409, ERROR_CODES.EMAIL_IN_USE, EMAIL_IN_USE_MESSAGE);
      }
    } else {
      if (!input.name) {
        throw new AppError(422, ERROR_CODES.VALIDATION_ERROR, 'Name is required to create an account.', [
          { field: 'name', message: 'Name is required to create an account.' },
        ]);
      }
      passwordHash = await hashPassword(input.password);
    }

    // Claim the invite first so two concurrent acceptances can never both succeed.
    const claimed = await models.Invite.findOneAndUpdate(
      { _id: invite._id, acceptedAt: null },
      { $set: { acceptedAt: now } },
      { new: true },
    ).lean<InviteDoc>();
    if (!claimed) {
      throw new AppError(400, ERROR_CODES.INVITE_INVALID, INVITE_INVALID_MESSAGE);
    }

    let createdUserId: string | null = null;
    let createdMemberId: string | null = null;
    try {
      if (!user) {
        try {
          const created = await User.create({
            email: invite.email,
            name: input.name!,
            passwordHash: passwordHash!,
          });
          user = created.toObject() as UserDoc;
          createdUserId = String(created._id);
        } catch (err) {
          if (!isDuplicateKeyError(err)) throw err;
          const racedUser = await User.findOne({ email: invite.email }).lean<UserDoc>();
          if (!racedUser) throw err;
          const passwordMatches = await verifyPassword(input.password, racedUser.passwordHash);
          if (!passwordMatches) {
            throw new AppError(409, ERROR_CODES.EMAIL_IN_USE, EMAIL_IN_USE_MESSAGE);
          }
          user = racedUser;
        }
      }

      const activeUser = user;
      if (!activeUser) {
        throw new Error('Failed to resolve user for invite acceptance.');
      }

      const member = await models.Member.create({
        userId: activeUser._id,
        email: invite.email,
        name: input.name ?? activeUser.name,
        roleIds: invite.roleIds,
        status: 'active',
        tokenVersion: 1,
        invitedByMemberId: invite.invitedByMemberId,
      });
      createdMemberId = String(member._id);

      await models.Invite.updateOne(
        { _id: invite._id },
        { $set: { acceptedByUserId: activeUser._id } },
      );

      await writeTenantAudit(models, {
        actorMemberId: member._id,
        actorEmail: member.email,
        action: 'invite.accepted',
        entityType: 'invite',
        entityId: String(invite._id),
        summary: `Accepted invite for ${invite.email} and joined the workspace.`,
      });

      return {
        user: { id: String(activeUser._id), email: activeUser.email, name: activeUser.name },
        tenant: { slug: tenant.slug, name: tenant.name },
        member: { id: String(member._id), email: member.email, name: member.name },
      };
    } catch (err) {
      if (createdMemberId) {
        await models.Member.deleteOne({ _id: createdMemberId }).catch(() => undefined);
      }
      await models.Invite.updateOne(
        { _id: invite._id },
        { $unset: { acceptedAt: 1, acceptedByUserId: 1 } },
      ).catch(() => undefined);
      if (createdUserId) {
        await User.deleteOne({ _id: createdUserId }).catch(() => undefined);
      }
      if (err instanceof AppError) throw err;
      if (isDuplicateKeyError(err)) {
        throw new AppError(409, ERROR_CODES.ALREADY_MEMBER, ALREADY_MEMBER_MESSAGE);
      }
      throw err;
    }
  });
}
