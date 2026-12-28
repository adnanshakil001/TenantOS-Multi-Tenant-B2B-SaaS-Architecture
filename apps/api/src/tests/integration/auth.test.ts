import { tenantDbName, type AuthMeResponse, type LoginResponse } from '@tenantos/shared';
import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../app.js';
import { closeMasterDb, connectMasterDb, getMasterModels } from '../../db/master.js';
import type { TenantModels } from '../../db/tenantModels.js';
import { tenantPool } from '../../db/tenantPool.js';
import { hashPassword } from '../../lib/password.js';
import { hashToken, signAccessToken, verifyAccessToken } from '../../lib/tokens.js';
import { invalidateTenantCache } from '../../middleware/tenantContext.js';
import { provisionTenant } from '../../modules/tenants/provisioning.service.js';

const PASSWORD = 'Password!123';
const ADMIN_EMAIL = 'admin@northwind.test';
const MANAGER_EMAIL = 'manager@northwind.test';
const VIEWER_EMAIL = 'viewer@northwind.test';
const KESTREL_ADMIN_EMAIL = 'admin@kestrel.test';

function cookieHeader(res: request.Response): string {
  const raw = res.headers['set-cookie'];
  const list = Array.isArray(raw) ? raw : raw ? [raw] : [];
  const found = list.find((cookie) => cookie.startsWith('tenantos_rt='));
  if (!found) throw new Error('Expected a tenantos_rt Set-Cookie header');
  return found;
}

function rawCookieValue(setCookie: string): string {
  const match = /^tenantos_rt=([^;]+)/.exec(setCookie);
  if (!match?.[1]) throw new Error(`Could not parse refresh cookie: ${setCookie}`);
  return match[1];
}

describe('auth API, host-only cookies & refresh rotation', () => {
  let mongod: MongoMemoryServer;
  let northwindTenantId = '';
  let kestrelTenantId = '';
  let northwindAdminMemberId = '';

  const app = createApp({
    NODE_ENV: 'test',
    PORT: 4000,
    BASE_DOMAIN: 'lvh.me',
    MASTER_DB_NAME: 'tenantos_master_auth_test',
    LOG_LEVEL: 'silent',
    ACCESS_TOKEN_TTL: '15m',
    REFRESH_TOKEN_TTL_DAYS: 7,
    TRUST_PROXY: false,
    MAX_TENANT_CONNECTIONS: 20,
    TENANT_IDLE_TTL_MS: 600_000,
  });

  function login(hostSlug: string, email: string, password: string = PASSWORD) {
    return request(app)
      .post('/api/v1/auth/login')
      .set('Host', `${hostSlug}.lvh.me`)
      .send({ email, password });
  }

  function getMe(hostSlug: string, token: string) {
    return request(app)
      .get('/api/v1/auth/me')
      .set('Host', `${hostSlug}.lvh.me`)
      .set('Authorization', `Bearer ${token}`);
  }

  function refresh(hostSlug: string, rawToken?: string) {
    const req = request(app).post('/api/v1/auth/refresh').set('Host', `${hostSlug}.lvh.me`);
    if (rawToken) req.set('Cookie', `tenantos_rt=${rawToken}`);
    return req;
  }

  function logout(hostSlug: string, rawToken?: string) {
    const req = request(app).post('/api/v1/auth/logout').set('Host', `${hostSlug}.lvh.me`);
    if (rawToken) req.set('Cookie', `tenantos_rt=${rawToken}`);
    return req;
  }

  async function withNorthwindMembers<T>(fn: (models: TenantModels) => Promise<T>) {
    return tenantPool.withTenantDb(tenantDbName('northwind'), fn);
  }

  async function withKestrelMembers<T>(fn: (models: TenantModels) => Promise<T>) {
    return tenantPool.withTenantDb(tenantDbName('kestrel'), fn);
  }

  beforeAll(async () => {
    mongod = await MongoMemoryServer.create();
    await connectMasterDb(mongod.getUri(), 'tenantos_master_auth_test');

    await provisionTenant(
      {
        slug: 'northwind',
        name: 'Northwind',
        ownerName: 'Northwind Admin',
        ownerEmail: ADMIN_EMAIL,
        ownerPassword: PASSWORD,
      },
      'lvh.me',
    );
    await provisionTenant(
      {
        slug: 'kestrel',
        name: 'Kestrel',
        ownerName: 'Kestrel Admin',
        ownerEmail: KESTREL_ADMIN_EMAIL,
        ownerPassword: PASSWORD,
      },
      'lvh.me',
    );

    const { Tenant, User } = getMasterModels();
    const northwind = await Tenant.findOne({ slug: 'northwind' }).lean();
    const kestrel = await Tenant.findOne({ slug: 'kestrel' }).lean();
    northwindTenantId = String(northwind!._id);
    kestrelTenantId = String(kestrel!._id);

    const passwordHash = await hashPassword(PASSWORD);
    const managerUser = await User.create({
      email: MANAGER_EMAIL,
      name: 'Northwind Manager',
      passwordHash,
    });
    const viewerUser = await User.create({
      email: VIEWER_EMAIL,
      name: 'Northwind Viewer',
      passwordHash,
    });

    await withNorthwindMembers(async (models) => {
      const roles = await models.Role.find({}).lean();
      const roleId = (key: string) => roles.find((r) => r.key === key)!._id;
      const adminMember = await models.Member.findOne({ email: ADMIN_EMAIL }).lean();
      northwindAdminMemberId = String(adminMember!._id);
      await models.Member.create([
        {
          userId: managerUser._id,
          email: MANAGER_EMAIL,
          name: 'Northwind Manager',
          roleIds: [roleId('manager')],
          status: 'active',
          tokenVersion: 1,
        },
        {
          userId: viewerUser._id,
          email: VIEWER_EMAIL,
          name: 'Northwind Viewer',
          roleIds: [roleId('viewer')],
          status: 'active',
          tokenVersion: 1,
        },
      ]);
    });
  }, 60_000);

  afterAll(async () => {
    await tenantPool.drainAll();
    await closeMasterDb();
    await mongod.stop();
  });

  beforeEach(async () => {
    invalidateTenantCache();
    const { RefreshToken, PlatformAuditLog } = getMasterModels();
    await RefreshToken.deleteMany({});
    await PlatformAuditLog.deleteMany({});
    await withNorthwindMembers(async (models) => {
      await models.Member.updateMany({}, { $set: { status: 'active', tokenVersion: 1 } });
    });
    await withKestrelMembers(async (models) => {
      await models.Member.updateMany({}, { $set: { status: 'active', tokenVersion: 1 } });
    });
  });

  it('logs in with bcrypt, returns access token + user/tenant/permissions and sets host-only cookie', async () => {
    const res = await login('northwind', '  ADMIN@Northwind.TEST ');

    expect(res.status).toBe(200);
    const data = res.body.data as LoginResponse;
    expect(data.user).toEqual({
      id: expect.any(String),
      email: ADMIN_EMAIL,
      name: 'Northwind Admin',
    });
    expect(data.tenant).toEqual({ slug: 'northwind', name: 'Northwind' });
    expect(data.permissions).toEqual(['*:*']);
    expect(data.accessToken).toBeTruthy();

    const claims = verifyAccessToken(data.accessToken)!;
    expect(claims).toMatchObject({
      sub: data.user.id,
      tid: northwindTenantId,
      tslug: 'northwind',
      tv: 1,
      iss: 'tenantos',
      aud: 'tenantos-api',
    });
    expect(claims.exp - claims.iat).toBe(900);

    const setCookie = cookieHeader(res);
    expect(setCookie).toMatch(/^tenantos_rt=[^;]+/);
    expect(setCookie).toMatch(/HttpOnly/i);
    expect(setCookie).toMatch(/SameSite=Lax/i);
    expect(setCookie).toMatch(/Path=\/api\/v1\/auth/);
    expect(setCookie).not.toMatch(/Domain=/i);
    expect(setCookie).not.toMatch(/(?:^|;\s*)Secure(?:;|$)/i);

    const { RefreshToken } = getMasterModels();
    const raw = rawCookieValue(setCookie);
    expect(raw).toMatch(/^[A-Za-z0-9_-]{43}$/);
    const stored = await RefreshToken.findOne({ tokenHash: hashToken(raw) }).lean();
    expect(stored).toBeTruthy();
    expect(stored?.tokenHash).not.toBe(raw);
    expect(String(stored?.tenantId)).toBe(northwindTenantId);
    expect(String(stored?.userId)).toBe(data.user.id);
    expect(stored?.familyId).toBeTruthy();
    expect(stored?.revokedAt).toBeNull();
    expect(await RefreshToken.countDocuments({ tokenHash: raw })).toBe(0);

    const expectedExpiry = Date.now() + 7 * 86_400_000;
    expect(Math.abs((stored?.expiresAt.getTime() ?? 0) - expectedExpiry)).toBeLessThan(60_000);
  });

  it('returns identical INVALID_CREDENTIALS for wrong password, unknown email, and non-member', async () => {
    const attempts = await Promise.all([
      login('northwind', ADMIN_EMAIL, 'WrongPassword!9'),
      login('northwind', 'nobody@northwind.test', PASSWORD),
      login('northwind', KESTREL_ADMIN_EMAIL, PASSWORD),
    ]);

    for (const res of attempts) {
      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe('INVALID_CREDENTIALS');
      expect(res.body.error.message).toBe(attempts[0]!.body.error.message);
      expect(res.headers['set-cookie']).toBeUndefined();
    }
    const { RefreshToken } = getMasterModels();
    expect(await RefreshToken.countDocuments({})).toBe(0);

    const invalidBody = await request(app)
      .post('/api/v1/auth/login')
      .set('Host', 'northwind.lvh.me')
      .send({ email: ADMIN_EMAIL, password: PASSWORD, tenantSlug: 'kestrel' });
    expect(invalidBody.status).toBe(422);
    expect(invalidBody.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('returns /auth/me with role-derived permissions for Admin, Manager, and Viewer', async () => {
    const adminLogin = await login('northwind', ADMIN_EMAIL);
    const managerLogin = await login('northwind', MANAGER_EMAIL);
    const viewerLogin = await login('northwind', VIEWER_EMAIL);

    const adminMe = await getMe('northwind', adminLogin.body.data.accessToken);
    expect(adminMe.status).toBe(200);
    const adminData = adminMe.body.data as AuthMeResponse;
    expect(adminData.user.email).toBe(ADMIN_EMAIL);
    expect(adminData.tenant).toEqual({ slug: 'northwind', name: 'Northwind' });
    expect(adminData.member).toEqual({ id: northwindAdminMemberId, status: 'active' });
    expect(adminData.roles.map((r) => r.key)).toEqual(['admin']);
    expect(adminData.permissions).toEqual(['*:*']);
    expect(adminData.featureFlags).toEqual({
      tasks: true,
      auditLog: true,
      customBranding: true,
    });
    expect(JSON.stringify(adminMe.body)).not.toMatch(/passwordHash|password/i);

    const managerMe = await getMe('northwind', managerLogin.body.data.accessToken);
    expect(managerMe.status).toBe(200);
    const managerData = managerMe.body.data as AuthMeResponse;
    expect(managerData.roles.map((r) => r.key)).toEqual(['manager']);
    expect(managerData.permissions).toContain('project:create');
    expect(managerData.permissions).toContain('member:invite');
    expect(managerData.permissions).not.toContain('billing:read');
    expect(managerData.permissions).not.toContain('role:manage');

    const viewerMe = await getMe('northwind', viewerLogin.body.data.accessToken);
    expect(viewerMe.status).toBe(200);
    const viewerData = viewerMe.body.data as AuthMeResponse;
    expect(viewerData.roles.map((r) => r.key)).toEqual(['viewer']);
    expect(viewerData.permissions).toEqual([
      'branding:read',
      'member:read',
      'project:read',
      'task:read',
    ]);

    expect((await request(app).get('/api/v1/auth/me').set('Host', 'northwind.lvh.me')).status).toBe(
      401,
    );
    expect((await getMe('northwind', 'not-a-jwt')).status).toBe(401);

    const missingMemberToken = signAccessToken({
      sub: new mongoose.Types.ObjectId().toHexString(),
      tid: northwindTenantId,
      tslug: 'northwind',
      tv: 1,
    });
    const missing = await getMe('northwind', missingMemberToken);
    expect(missing.status).toBe(401);
    expect(missing.body.error.code).toBe('UNAUTHENTICATED');

    const rootLogin = await request(app)
      .post('/api/v1/auth/login')
      .set('Host', 'lvh.me')
      .send({ email: ADMIN_EMAIL, password: PASSWORD });
    expect(rootLogin.status).toBe(404);
    expect(rootLogin.body.error.code).toBe('TENANT_NOT_FOUND');
  });

  it('rotates refresh tokens and revokes the whole family on replay with an audit event', async () => {
    const loginRes = await login('northwind', ADMIN_EMAIL);
    const raw1 = rawCookieValue(cookieHeader(loginRes));

    const rotateRes = await refresh('northwind', raw1);
    expect(rotateRes.status).toBe(200);
    expect(rotateRes.body.data.accessToken).toBeTruthy();
    expect(verifyAccessToken(rotateRes.body.data.accessToken)).toBeTruthy();

    const raw2 = rawCookieValue(cookieHeader(rotateRes));
    expect(raw2).not.toBe(raw1);

    const { RefreshToken, PlatformAuditLog } = getMasterModels();
    const oldRecord = await RefreshToken.findOne({ tokenHash: hashToken(raw1) }).lean();
    const newRecord = await RefreshToken.findOne({ tokenHash: hashToken(raw2) }).lean();
    expect(oldRecord?.revokedAt).toBeInstanceOf(Date);
    expect(oldRecord?.replacedByTokenHash).toBe(hashToken(raw2));
    expect(newRecord?.familyId).toBe(oldRecord?.familyId);
    expect(newRecord?.revokedAt).toBeNull();

    const replay = await refresh('northwind', raw1);
    expect(replay.status).toBe(401);
    expect(replay.body.error.code).toBe('SESSION_REVOKED');
    expect(replay.headers['set-cookie']).toBeUndefined();

    const family = await RefreshToken.find({ familyId: oldRecord!.familyId }).lean();
    expect(family.length).toBeGreaterThanOrEqual(2);
    expect(family.every((token) => token.revokedAt instanceof Date)).toBe(true);

    const audit = await PlatformAuditLog.findOne({ event: 'refresh_token.reuse' }).lean();
    expect(audit).toBeTruthy();
    expect(audit?.tenantSlug).toBe('northwind');
    expect(audit?.severity).toBe('warning');
    expect((audit?.meta as { familyId?: string }).familyId).toBe(oldRecord!.familyId);

    // The rotated token is burned too because the whole family was revoked.
    const afterReplay = await refresh('northwind', raw2);
    expect(afterReplay.status).toBe(401);

    const missing = await refresh('northwind');
    expect(missing.status).toBe(401);
    expect(missing.body.error.code).toBe('UNAUTHENTICATED');
    const garbage = await refresh('northwind', 'garbage-token');
    expect(garbage.status).toBe(401);
    expect(garbage.body.error.code).toBe('UNAUTHENTICATED');
  });

  it('rejects an expired refresh token without issuing a new access token', async () => {
    const loginRes = await login('northwind', ADMIN_EMAIL);
    const raw = rawCookieValue(cookieHeader(loginRes));
    const { RefreshToken } = getMasterModels();
    await RefreshToken.updateOne(
      { tokenHash: hashToken(raw) },
      { $set: { expiresAt: new Date(Date.now() - 1000) } },
    );

    const res = await refresh('northwind', raw);
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHENTICATED');
    expect(res.headers['set-cookie']).toBeUndefined();
  });

  it('logs out idempotently, revokes the token family, and clears the cookie', async () => {
    const loginRes = await login('northwind', ADMIN_EMAIL);
    const raw = rawCookieValue(cookieHeader(loginRes));

    const res = await logout('northwind', raw);
    expect(res.status).toBe(204);
    const clearCookie = cookieHeader(res);
    expect(clearCookie).toMatch(/^tenantos_rt=;/);
    expect(clearCookie).toMatch(/Path=\/api\/v1\/auth/);
    expect(clearCookie).not.toMatch(/Domain=/i);
    expect(clearCookie).toMatch(/Expires=Thu, 01 Jan 1970/);

    const { RefreshToken } = getMasterModels();
    const record = await RefreshToken.findOne({ tokenHash: hashToken(raw) }).lean();
    expect(record?.revokedAt).toBeInstanceOf(Date);

    const refreshAfter = await refresh('northwind', raw);
    expect(refreshAfter.status).toBe(401);

    expect((await logout('northwind', raw)).status).toBe(204);
    expect((await logout('northwind')).status).toBe(204);
  });

  it('rejects existing access tokens when member tokenVersion bumps or status suspends', async () => {
    const loginRes = await login('northwind', ADMIN_EMAIL);
    const oldAccessToken = loginRes.body.data.accessToken as string;
    const rawCookie = rawCookieValue(cookieHeader(loginRes));

    await withNorthwindMembers(async (models) => {
      await models.Member.updateOne(
        { email: ADMIN_EMAIL },
        { $set: { tokenVersion: 2 } },
      );
    });

    const revoked = await getMe('northwind', oldAccessToken);
    expect(revoked.status).toBe(401);
    expect(revoked.body.error.code).toBe('SESSION_REVOKED');

    // Refresh re-reads the member and mints a token bound to the new tokenVersion.
    const refreshed = await refresh('northwind', rawCookie);
    expect(refreshed.status).toBe(200);
    const freshAccessToken = refreshed.body.data.accessToken as string;
    expect(verifyAccessToken(freshAccessToken)?.tv).toBe(2);
    const freshCookie = rawCookieValue(cookieHeader(refreshed));
    expect((await getMe('northwind', freshAccessToken)).status).toBe(200);

    await withNorthwindMembers(async (models) => {
      await models.Member.updateOne(
        { email: ADMIN_EMAIL },
        { $set: { status: 'suspended', tokenVersion: 3 } },
      );
    });

    const suspended = await getMe('northwind', freshAccessToken);
    expect(suspended.status).toBe(401);
    expect(suspended.body.error.code).toBe('SESSION_REVOKED');

    const refreshSuspended = await refresh('northwind', freshCookie);
    expect(refreshSuspended.status).toBe(401);
    expect(refreshSuspended.body.error.code).toBe('SESSION_REVOKED');

    const { RefreshToken } = getMasterModels();
    const family = await RefreshToken.find({}).lean();
    expect(family.length).toBeGreaterThan(0);
    expect(family.every((token) => token.revokedAt instanceof Date)).toBe(true);

    const inactiveLogin = await login('northwind', ADMIN_EMAIL);
    expect(inactiveLogin.status).toBe(401);
    expect(inactiveLogin.body.error.code).toBe('INVALID_CREDENTIALS');
  });

  it('blocks cross-tenant access tokens and refresh cookies with 403 and platform audit', async () => {
    const loginRes = await login('northwind', ADMIN_EMAIL);
    const accessToken = loginRes.body.data.accessToken as string;
    const rawCookie = rawCookieValue(cookieHeader(loginRes));

    const mismatch = await getMe('kestrel', accessToken);
    expect(mismatch.status).toBe(403);
    expect(mismatch.body.error.code).toBe('TENANT_MISMATCH');
    expect(mismatch.body.data).toBeUndefined();

    const { PlatformAuditLog } = getMasterModels();
    const accessAudit = await PlatformAuditLog.findOne({
      event: 'cross_tenant.access_attempt',
    }).lean();
    expect(accessAudit).toBeTruthy();
    expect(accessAudit?.tenantSlug).toBe('kestrel');
    expect(String(accessAudit?.tenantId)).toBe(kestrelTenantId);
    expect(accessAudit?.meta).toMatchObject({
      tokenTenantId: northwindTenantId,
      tokenTenantSlug: 'northwind',
      method: 'GET',
      path: '/me',
    });

    const crossRefresh = await refresh('kestrel', rawCookie);
    expect(crossRefresh.status).toBe(403);
    expect(crossRefresh.body.error.code).toBe('TENANT_MISMATCH');
    expect(crossRefresh.headers['set-cookie']).toBeUndefined();

    const refreshAudits = await PlatformAuditLog.find({
      event: 'cross_tenant.access_attempt',
    }).lean();
    expect(refreshAudits).toHaveLength(2);
    expect(
      refreshAudits.some(
        (entry) => (entry.meta as { scope?: string }).scope === 'refresh_token',
      ),
    ).toBe(true);

    // The mismatched refresh attempt must not burn the legitimate host's session.
    const stillValid = await refresh('northwind', rawCookie);
    expect(stillValid.status).toBe(200);
  });
});
