import { randomUUID } from 'node:crypto';
import {
  ERROR_CODES,
  type AuthTenant,
  type AuthUser,
  type LoginInput,
} from '@tenantos/shared';
import { getMasterModels } from '../../db/master.js';
import type { RefreshTokenDoc, TenantDoc, UserDoc } from '../../db/masterModels.js';
import type { MemberDoc } from '../../db/tenantModels.js';
import { tenantPool } from '../../db/tenantPool.js';
import { AppError } from '../../lib/errors.js';
import { verifyPassword } from '../../lib/password.js';
import { writePlatformAudit } from '../../lib/platformAudit.js';
import {
  generateRefreshToken,
  getRefreshTokenTtlMs,
  hashToken,
  signAccessToken,
} from '../../lib/tokens.js';
import {
  expandPermissions,
  loadMemberRoles,
  toRoleSummaries,
  type MemberRoleSummary,
} from './memberPermissions.js';

// Fixed cost-12 bcrypt hash of a non-secret string; compared when an email is unknown so
// login timing does not reveal whether an account exists.
const DUMMY_PASSWORD_HASH = '$2b$12$aFqoKVVVPAUFuB8KaHodSuWI9dMD1e2lUgq6r.Qxb3BVeHCUvhDJS';

const INVALID_CREDENTIALS_MESSAGE = 'Invalid email or password.';
const REVOKED_MESSAGE = 'Session has been revoked. Please sign in again.';
const REUSE_MESSAGE = 'Session is no longer valid. Please sign in again.';

export interface RequestMeta {
  ip?: string;
  userAgent?: string;
}

interface MemberSession {
  member: MemberDoc;
  roles: MemberRoleSummary[];
  permissions: string[];
}

export interface LoginServiceResult {
  accessToken: string;
  user: AuthUser;
  tenant: AuthTenant;
  permissions: string[];
  refreshToken: string;
  refreshExpiresAt: Date;
}

export interface RefreshServiceResult {
  accessToken: string;
  refreshToken: string;
  refreshExpiresAt: Date;
}

async function loadActiveMemberSession(
  dbName: string,
  userId: string,
): Promise<MemberSession | null> {
  return tenantPool.withTenantDb(dbName, async (models) => {
    const member = await models.Member.findOne({ userId }).lean<MemberDoc>();
    if (!member || member.status !== 'active') return null;
    const roles = await loadMemberRoles(models, member.roleIds);
    return {
      member,
      roles: toRoleSummaries(roles),
      permissions: expandPermissions(roles),
    };
  });
}

async function revokeFamily(familyId: string): Promise<void> {
  const { RefreshToken } = getMasterModels();
  await RefreshToken.updateMany({ familyId, revokedAt: null }, { $set: { revokedAt: new Date() } });
}

export async function loginTenantUser(
  input: LoginInput,
  tenant: TenantDoc,
  meta: RequestMeta,
): Promise<LoginServiceResult> {
  const { User, RefreshToken } = getMasterModels();
  const user = await User.findOne({ email: input.email }).lean<UserDoc>();

  if (!user) {
    await verifyPassword(input.password, DUMMY_PASSWORD_HASH);
    throw new AppError(401, ERROR_CODES.INVALID_CREDENTIALS, INVALID_CREDENTIALS_MESSAGE);
  }

  const passwordOk = await verifyPassword(input.password, user.passwordHash);
  if (!passwordOk) {
    throw new AppError(401, ERROR_CODES.INVALID_CREDENTIALS, INVALID_CREDENTIALS_MESSAGE);
  }

  const session = await tenantPool.withTenantDb(tenant.dbName, async (models) => {
    const member = await models.Member.findOne({ userId: user._id }).lean<MemberDoc>();
    if (!member || member.status !== 'active') return null;
    const roles = await loadMemberRoles(models, member.roleIds);
    await models.Member.updateOne({ _id: member._id }, { $set: { lastLoginAt: new Date() } });
    return {
      member,
      roles: toRoleSummaries(roles),
      permissions: expandPermissions(roles),
    };
  });

  // Missing membership and inactive membership are indistinguishable from wrong credentials.
  if (!session) {
    throw new AppError(401, ERROR_CODES.INVALID_CREDENTIALS, INVALID_CREDENTIALS_MESSAGE);
  }

  const token = generateRefreshToken();
  const expiresAt = new Date(Date.now() + getRefreshTokenTtlMs());
  await RefreshToken.create({
    tokenHash: token.hash,
    userId: user._id,
    tenantId: tenant._id,
    familyId: randomUUID(),
    expiresAt,
    ip: meta.ip,
    userAgent: meta.userAgent,
  });

  const accessToken = signAccessToken({
    sub: String(user._id),
    tid: String(tenant._id),
    tslug: tenant.slug,
    tv: session.member.tokenVersion,
  });

  return {
    accessToken,
    user: { id: String(user._id), email: user.email, name: user.name },
    tenant: { slug: tenant.slug, name: tenant.name },
    permissions: session.permissions,
    refreshToken: token.raw,
    refreshExpiresAt: expiresAt,
  };
}

export async function rotateRefreshToken(
  rawToken: string,
  tenant: TenantDoc,
  meta: RequestMeta,
): Promise<RefreshServiceResult> {
  const { RefreshToken } = getMasterModels();
  const tokenHash = hashToken(rawToken);
  const record = await RefreshToken.findOne({ tokenHash }).lean<RefreshTokenDoc>();

  if (!record || record.expiresAt.getTime() <= Date.now()) {
    throw new AppError(
      401,
      ERROR_CODES.UNAUTHENTICATED,
      'Session expired or invalid. Please sign in again.',
    );
  }

  // Replay of a rotated/revoked token: burn the whole family and leave an audit trail.
  if (record.revokedAt) {
    await revokeFamily(record.familyId);
    await writePlatformAudit({
      event: 'refresh_token.reuse',
      severity: 'warning',
      tenantId: record.tenantId,
      tenantSlug: tenant.slug,
      actorUserId: record.userId,
      ip: meta.ip,
      userAgent: meta.userAgent,
      meta: { familyId: record.familyId, tokenId: String(record._id) },
    });
    throw new AppError(401, ERROR_CODES.SESSION_REVOKED, REUSE_MESSAGE);
  }

  if (String(record.tenantId) !== String(tenant._id)) {
    await writePlatformAudit({
      event: 'cross_tenant.access_attempt',
      severity: 'warning',
      tenantId: tenant._id,
      tenantSlug: tenant.slug,
      actorUserId: record.userId,
      ip: meta.ip,
      userAgent: meta.userAgent,
      meta: {
        scope: 'refresh_token',
        tokenTenantId: String(record.tenantId),
        hostTenantId: String(tenant._id),
        familyId: record.familyId,
      },
    });
    throw new AppError(
      403,
      ERROR_CODES.TENANT_MISMATCH,
      'This session belongs to a different workspace.',
    );
  }

  const session = await loadActiveMemberSession(tenant.dbName, String(record.userId));
  if (!session) {
    await revokeFamily(record.familyId);
    throw new AppError(401, ERROR_CODES.SESSION_REVOKED, REVOKED_MESSAGE);
  }

  const next = generateRefreshToken();
  const now = new Date();
  const expiresAt = new Date(now.getTime() + getRefreshTokenTtlMs());

  // Conditional revoke makes rotation atomic: only one concurrent request can win.
  const rotated = await RefreshToken.updateOne(
    { _id: record._id, revokedAt: null },
    { $set: { revokedAt: now, replacedByTokenHash: next.hash } },
  );
  if (rotated.modifiedCount === 0) {
    await revokeFamily(record.familyId);
    await writePlatformAudit({
      event: 'refresh_token.reuse',
      severity: 'warning',
      tenantId: record.tenantId,
      tenantSlug: tenant.slug,
      actorUserId: record.userId,
      ip: meta.ip,
      userAgent: meta.userAgent,
      meta: { familyId: record.familyId, tokenId: String(record._id), race: true },
    });
    throw new AppError(401, ERROR_CODES.SESSION_REVOKED, REUSE_MESSAGE);
  }

  await RefreshToken.create({
    tokenHash: next.hash,
    userId: record.userId,
    tenantId: record.tenantId,
    familyId: record.familyId,
    expiresAt,
    ip: meta.ip,
    userAgent: meta.userAgent,
  });

  const accessToken = signAccessToken({
    sub: String(record.userId),
    tid: String(tenant._id),
    tslug: tenant.slug,
    tv: session.member.tokenVersion,
  });

  return { accessToken, refreshToken: next.raw, refreshExpiresAt: expiresAt };
}

export async function logoutTenantSession(rawToken: string, tenant: TenantDoc): Promise<void> {
  const { RefreshToken } = getMasterModels();
  const record = await RefreshToken.findOne({ tokenHash: hashToken(rawToken) }).lean<RefreshTokenDoc>();
  if (!record) return;
  // Never let a cookie from another host revoke a family it does not own.
  if (String(record.tenantId) !== String(tenant._id)) return;
  await revokeFamily(record.familyId);
}
