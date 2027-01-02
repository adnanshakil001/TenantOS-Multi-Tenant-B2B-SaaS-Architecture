import {
  SYSTEM_ROLES,
  tenantDbName,
  type AcceptInviteResponse,
  type AuditLogDto,
  type CreateInviteResponse,
  type FeatureFlagsDto,
  type InviteDto,
  type LoginResponse,
} from '@tenantos/shared';
import { MongoMemoryServer } from 'mongodb-memory-server';
import type { Types } from 'mongoose';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../app.js';
import { closeMasterDb, connectMasterDb, getMasterModels } from '../../db/master.js';
import type { TenantDoc } from '../../db/masterModels.js';
import type { InviteDoc, MemberDoc, TenantAuditLogDoc, TenantModels } from '../../db/tenantModels.js';
import { tenantPool } from '../../db/tenantPool.js';
import { hashPassword, verifyPassword } from '../../lib/password.js';
import { hashToken } from '../../lib/tokens.js';
import { invalidateTenantCache } from '../../middleware/tenantContext.js';
import { provisionTenant } from '../../modules/tenants/provisioning.service.js';

const PASSWORD = 'Password!123';
const ADMIN_EMAIL = 'admin@northwind.test';
const MANAGER_EMAIL = 'manager@northwind.test';
const VIEWER_EMAIL = 'viewer@northwind.test';
const KESTREL_ADMIN_EMAIL = 'admin@kestrel.test';
const EXISTING_EMAIL = 'existing@shared.test';
const MISSING_ID = '0123456789abcdef01234567';

type Method = 'get' | 'post' | 'patch' | 'delete';
type BaselineKey = 'admin' | 'manager' | 'viewer';

describe('invites, feature flags, and audit log API (P4b)', () => {
  let mongod: MongoMemoryServer;
  let existingUserId: Types.ObjectId;
  const userIds: Record<BaselineKey, Types.ObjectId> = {} as Record<BaselineKey, Types.ObjectId>;
  const roleIds: Record<'admin' | 'manager' | 'viewer', string> = {
    admin: '',
    manager: '',
    viewer: '',
  };
  const memberIds: Record<BaselineKey, string> = {
    admin: '',
    manager: '',
    viewer: '',
  };
  const tokens = {
    admin: '',
    manager: '',
    viewer: '',
    kestrelAdmin: '',
  };

  const app = createApp({
    NODE_ENV: 'test',
    PORT: 4000,
    BASE_DOMAIN: 'lvh.me',
    MASTER_DB_NAME: 'tenantos_master_p4b_test',
    LOG_LEVEL: 'silent',
    ACCESS_TOKEN_TTL: '15m',
    REFRESH_TOKEN_TTL_DAYS: 7,
    TRUST_PROXY: false,
    MAX_TENANT_CONNECTIONS: 20,
    TENANT_IDLE_TTL_MS: 600_000,
  });

  function api(method: Method, path: string, token?: string, host = 'northwind') {
    const req = request(app)[method](path).set('Host', `${host}.lvh.me`);
    return token ? req.set('Authorization', `Bearer ${token}`) : req;
  }

  function acceptInviteRequest(
    host: string,
    body: Record<string, unknown>,
    path = '/api/v1/auth/accept-invite',
  ) {
    return request(app).post(path).set('Host', `${host}.lvh.me`).send(body);
  }

  async function withNorthwind<T>(fn: (models: TenantModels) => Promise<T>): Promise<T> {
    return tenantPool.withTenantDb(tenantDbName('northwind'), fn);
  }

  async function withKestrel<T>(fn: (models: TenantModels) => Promise<T>): Promise<T> {
    return tenantPool.withTenantDb(tenantDbName('kestrel'), fn);
  }

  async function login(slug: string, email: string, password: string = PASSWORD): Promise<string> {
    const res = await request(app)
      .post('/api/v1/auth/login')
      .set('Host', `${slug}.lvh.me`)
      .send({ email, password });
    expect(res.status).toBe(200);
    return (res.body.data as LoginResponse).accessToken;
  }

  async function auditActions(): Promise<string[]> {
    return withNorthwind(async (models) => {
      const rows = await models.TenantAuditLog.find({})
        .sort({ createdAt: 1, _id: 1 })
        .lean<TenantAuditLogDoc[]>();
      return rows.map((row) => row.action);
    });
  }

  async function resetNorthwind(): Promise<void> {
    const baseline = await withNorthwind(async (models) => {
      await Promise.all([
        models.Role.deleteMany({}),
        models.Member.deleteMany({}),
        models.Invite.deleteMany({}),
        models.TenantAuditLog.deleteMany({}),
        models.Project.deleteMany({}),
        models.Task.deleteMany({}),
      ]);

      const adminRole = await models.Role.create({
        key: 'admin',
        name: 'Admin',
        description: 'Full access to workspace, RBAC, branding, and billing.',
        permissions: ['*:*'],
        isSystem: true,
      });
      const managerRole = await models.Role.create({
        key: 'manager',
        name: 'Manager',
        description: 'Manage projects, tasks, and invites without billing or role admin.',
        permissions: SYSTEM_ROLES.find((role) => role.key === 'manager')!.permissions,
        isSystem: true,
      });
      const viewerRole = await models.Role.create({
        key: 'viewer',
        name: 'Viewer',
        description: 'Read-only access to projects, tasks, members, and branding.',
        permissions: [...SYSTEM_ROLES.find((role) => role.key === 'viewer')!.permissions],
        isSystem: true,
      });

      const adminMember = await models.Member.create({
        userId: userIds.admin,
        email: ADMIN_EMAIL,
        name: 'Northwind Admin',
        roleIds: [adminRole._id],
        status: 'active',
        tokenVersion: 1,
      });
      const managerMember = await models.Member.create({
        userId: userIds.manager,
        email: MANAGER_EMAIL,
        name: 'Northwind Manager',
        roleIds: [managerRole._id],
        status: 'active',
        tokenVersion: 1,
      });
      const viewerMember = await models.Member.create({
        userId: userIds.viewer,
        email: VIEWER_EMAIL,
        name: 'Northwind Viewer',
        roleIds: [viewerRole._id],
        status: 'active',
        tokenVersion: 1,
      });

      return {
        adminRoleId: String(adminRole._id),
        managerRoleId: String(managerRole._id),
        viewerRoleId: String(viewerRole._id),
        adminMemberId: String(adminMember._id),
        managerMemberId: String(managerMember._id),
        viewerMemberId: String(viewerMember._id),
      };
    });

    roleIds.admin = baseline.adminRoleId;
    roleIds.manager = baseline.managerRoleId;
    roleIds.viewer = baseline.viewerRoleId;
    memberIds.admin = baseline.adminMemberId;
    memberIds.manager = baseline.managerMemberId;
    memberIds.viewer = baseline.viewerMemberId;
  }

  async function createInvite(
    email: string,
    roleIdsInput: string[],
    token: string = tokens.admin,
    host = 'northwind',
  ) {
    return api('post', '/api/v1/invites', token, host).send({
      email,
      roleIds: roleIdsInput,
    });
  }

  beforeAll(async () => {
    mongod = await MongoMemoryServer.create();
    await connectMasterDb(mongod.getUri(), 'tenantos_master_p4b_test');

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

    const { User } = getMasterModels();
    const passwordHash = await hashPassword(PASSWORD);
    const admin = await User.findOne({ email: ADMIN_EMAIL }).lean();
    const manager = await User.create({
      email: MANAGER_EMAIL,
      name: 'Northwind Manager',
      passwordHash,
    });
    const viewer = await User.create({
      email: VIEWER_EMAIL,
      name: 'Northwind Viewer',
      passwordHash,
    });
    const existing = await User.create({
      email: EXISTING_EMAIL,
      name: 'Existing Person',
      passwordHash,
    });
    userIds.admin = admin!._id;
    userIds.manager = manager._id;
    userIds.viewer = viewer._id;
    existingUserId = existing._id;

    await resetNorthwind();

    tokens.admin = await login('northwind', ADMIN_EMAIL);
    tokens.manager = await login('northwind', MANAGER_EMAIL);
    tokens.viewer = await login('northwind', VIEWER_EMAIL);
    tokens.kestrelAdmin = await login('kestrel', KESTREL_ADMIN_EMAIL);
  }, 60_000);

  afterAll(async () => {
    await tenantPool.drainAll();
    await closeMasterDb();
    await mongod.stop();
  });

  beforeEach(async () => {
    await resetNorthwind();
    await withKestrel(async (models) => {
      await models.TenantAuditLog.deleteMany({});
    });
    const { Tenant } = getMasterModels();
    await Tenant.updateMany(
      {},
      {
        $set: {
          featureFlags: { tasks: true, auditLog: true, customBranding: true },
        },
      },
    );
    invalidateTenantCache();
  });

  it('manages invite creation, listing, privilege guardrails, and revocation', async () => {
    const customRole = await api('post', '/api/v1/roles', tokens.admin).send({
      name: 'Billing Manager',
      permissions: ['billing:read', 'billing:manage', 'project:read'],
    });
    expect(customRole.status).toBe(201);
    const customRoleId = customRole.body.data.id as string;

    const created = await createInvite('  New@Northwind.TEST ', [
      customRoleId,
      roleIds.viewer,
      customRoleId,
    ]);
    expect(created.status).toBe(201);
    const createdData = created.body.data as CreateInviteResponse;
    expect(createdData.inviteId).toMatch(/^[0-9a-f]{24}$/);
    expect(createdData.token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    const expiresAtMs = Date.parse(createdData.expiresAt);
    expect(Math.abs(expiresAtMs - (Date.now() + 7 * 86_400_000))).toBeLessThan(60_000);

    const stored = await withNorthwind((models) =>
      models.Invite.findById(createdData.inviteId).lean<InviteDoc>(),
    );
    expect(stored).toMatchObject({
      email: 'new@northwind.test',
      tokenHash: hashToken(createdData.token),
    });
    expect(stored?.tokenHash).not.toBe(createdData.token);
    expect(stored?.roleIds.map(String)).toEqual([customRoleId, roleIds.viewer]);
    expect(stored?.acceptedAt).toBeUndefined();
    expect(await auditActions()).toContain('invite.created');

    const duplicate = await createInvite('new@northwind.test', [roleIds.viewer]);
    expect(duplicate.status).toBe(409);
    expect(duplicate.body.error.code).toBe('INVITE_PENDING');

    const existingMember = await createInvite(MANAGER_EMAIL, [roleIds.viewer]);
    expect(existingMember.status).toBe(409);
    expect(existingMember.body.error.code).toBe('ALREADY_MEMBER');

    const unknownRole = await createInvite('unknown-role@northwind.test', [MISSING_ID]);
    expect(unknownRole.status).toBe(422);
    expect(unknownRole.body.error.code).toBe('VALIDATION_ERROR');
    expect(unknownRole.body.error.details[0].field).toBe('roleIds');

    const list = await api('get', '/api/v1/invites', tokens.admin);
    expect(list.status).toBe(200);
    expect(list.body.meta).toMatchObject({ page: 1, limit: 20, total: 1, totalPages: 1 });
    const listed = list.body.data as InviteDto[];
    expect(listed).toHaveLength(1);
    expect(listed[0]).toMatchObject({
      id: createdData.inviteId,
      email: 'new@northwind.test',
      roleIds: [customRoleId, roleIds.viewer],
      status: 'pending',
      invitedByMemberId: memberIds.admin,
    });
    expect(listed[0]?.roles.map((role) => role.key)).toEqual(['billing-manager', 'viewer']);
    expect('token' in (listed[0] as unknown as Record<string, unknown>)).toBe(false);
    expect('tokenHash' in (listed[0] as unknown as Record<string, unknown>)).toBe(false);

    // Viewer has member:read, so pending invites are visible; Manager can invite.
    expect((await api('get', '/api/v1/invites', tokens.viewer)).status).toBe(200);
    expect((await api('get', '/api/v1/invites')).status).toBe(401);
    expect((await api('get', '/api/v1/invites?limit=101', tokens.admin)).status).toBe(422);
    expect((await api('get', '/api/v1/invites?status=pending', tokens.admin)).status).toBe(422);

    const managerInvite = await createInvite(
      'manager-invited@northwind.test',
      [roleIds.viewer],
      tokens.manager,
    );
    expect(managerInvite.status).toBe(201);
    const escalation = await createInvite(
      'escalation@northwind.test',
      [roleIds.admin],
      tokens.manager,
    );
    expect(escalation.status).toBe(403);
    expect(escalation.body.error.code).toBe('FORBIDDEN');
    expect(escalation.body.error.details[0].field).toBe('roleIds');

    const managerCustom = await createInvite(
      'manager-custom@northwind.test',
      [customRoleId],
      tokens.manager,
    );
    expect(managerCustom.status).toBe(403);
    expect(managerCustom.body.error.code).toBe('FORBIDDEN');

    const viewerInvite = await createInvite(
      'viewer-blocked@northwind.test',
      [roleIds.viewer],
      tokens.viewer,
    );
    expect(viewerInvite.status).toBe(403);
    expect(viewerInvite.body.error.details[0].required).toBe('member:invite');

    const roleInUse = await api('delete', `/api/v1/roles/${customRoleId}`, tokens.admin);
    expect(roleInUse.status).toBe(409);
    expect(roleInUse.body.error.code).toBe('ROLE_IN_USE');

    const revoked = await api('delete', `/api/v1/invites/${createdData.inviteId}`, tokens.admin);
    expect(revoked.status).toBe(204);
    expect(revoked.body).toEqual({});
    expect(await auditActions()).toContain('invite.revoked');
    expect(await withNorthwind((models) => models.Invite.countDocuments({}))).toBe(1);

    const revokedTokenAccept = await acceptInviteRequest('northwind', {
      token: createdData.token,
      name: 'Revoked User',
      password: 'RevokedPass!123',
    });
    expect(revokedTokenAccept.status).toBe(400);
    expect(revokedTokenAccept.body.error.code).toBe('INVITE_INVALID');

    expect(
      (await api('delete', `/api/v1/invites/${createdData.inviteId}`, tokens.admin)).status,
    ).toBe(404);
    expect((await api('delete', '/api/v1/invites/not-an-id', tokens.admin)).status).toBe(422);
    expect(
      (await api('delete', `/api/v1/invites/${MISSING_ID}`, tokens.viewer)).status,
    ).toBe(403);

    const managerPendingId = (managerInvite.body.data as CreateInviteResponse).inviteId;
    expect(
      (await api('delete', `/api/v1/invites/${managerPendingId}`, tokens.manager)).status,
    ).toBe(204);
    const emptyList = await api('get', '/api/v1/invites', tokens.admin);
    expect(emptyList.body.meta).toMatchObject({ total: 0, totalPages: 0 });
    expect(emptyList.body.data).toEqual([]);
  }, 30_000);

  it('accepts a new-user invite exactly once and creates the global user, member, and audit', async () => {
    const created = await createInvite('new.user@northwind.test', [roleIds.viewer]);
    expect(created.status).toBe(201);
    const { inviteId, token } = created.body.data as CreateInviteResponse;

    const missingName = await acceptInviteRequest('northwind', {
      token,
      password: 'NewPass!123',
    });
    expect(missingName.status).toBe(422);
    expect(missingName.body.error.code).toBe('VALIDATION_ERROR');
    expect(missingName.body.error.details[0].field).toBe('name');
    const beforeAccept = await withNorthwind((models) =>
      models.Invite.findById(inviteId).lean<InviteDoc>(),
    );
    expect(beforeAccept?.acceptedAt).toBeUndefined();
    expect(
      await withNorthwind((models) => models.Member.findOne({ email: 'new.user@northwind.test' })),
    ).toBeNull();

    const accepted = await acceptInviteRequest('northwind', {
      token,
      name: '  New User ',
      password: 'NewPass!123',
    });
    expect(accepted.status).toBe(200);
    const acceptedData = accepted.body.data as AcceptInviteResponse;
    expect(acceptedData).toMatchObject({
      user: { email: 'new.user@northwind.test', name: 'New User' },
      tenant: { slug: 'northwind', name: 'Northwind' },
      member: { email: 'new.user@northwind.test', name: 'New User' },
    });
    expect(acceptedData.member.id).toMatch(/^[0-9a-f]{24}$/);
    expect(JSON.stringify(accepted.body)).not.toMatch(/password|passwordHash/i);

    const { User } = getMasterModels();
    const user = await User.findOne({ email: 'new.user@northwind.test' }).lean();
    expect(user).toBeTruthy();
    expect(String(user!._id)).toBe(acceptedData.user.id);
    expect(await verifyPassword('NewPass!123', user!.passwordHash)).toBe(true);

    const storedInvite = await withNorthwind((models) =>
      models.Invite.findById(inviteId).lean<InviteDoc>(),
    );
    expect(storedInvite?.acceptedAt).toBeInstanceOf(Date);
    expect(String(storedInvite?.acceptedByUserId)).toBe(acceptedData.user.id);

    const member = await withNorthwind((models) =>
      models.Member.findOne({ email: 'new.user@northwind.test' }).lean<MemberDoc>(),
    );
    expect(member).toMatchObject({
      email: 'new.user@northwind.test',
      name: 'New User',
      status: 'active',
      tokenVersion: 1,
    });
    expect(String(member?.userId)).toBe(acceptedData.user.id);
    expect(member?.roleIds.map(String)).toEqual([roleIds.viewer]);
    expect(String(member?.invitedByMemberId)).toBe(memberIds.admin);

    const acceptedAudit = await withNorthwind((models) =>
      models.TenantAuditLog.findOne({ action: 'invite.accepted' }).lean<TenantAuditLogDoc>(),
    );
    expect(acceptedAudit).toMatchObject({
      action: 'invite.accepted',
      entityType: 'invite',
      entityId: inviteId,
      actorEmail: 'new.user@northwind.test',
    });

    // Single use: replaying the same token always fails.
    const replay = await acceptInviteRequest('northwind', {
      token,
      name: 'New User Again',
      password: 'NewPass!123',
    });
    expect(replay.status).toBe(400);
    expect(replay.body.error.code).toBe('INVITE_INVALID');

    // The accepted member can sign in and receives the invited role.
    const loginRes = await request(app)
      .post('/api/v1/auth/login')
      .set('Host', 'northwind.lvh.me')
      .send({ email: 'new.user@northwind.test', password: 'NewPass!123' });
    expect(loginRes.status).toBe(200);
    const loginData = loginRes.body.data as LoginResponse;
    expect(loginData.user.email).toBe('new.user@northwind.test');
    expect(loginData.permissions).toEqual(
      expect.arrayContaining(['member:read', 'project:read', 'task:read']),
    );
    const me = await api('get', '/api/v1/auth/me', loginData.accessToken);
    expect(me.status).toBe(200);
    expect(me.body.data.roles).toEqual([{ id: roleIds.viewer, key: 'viewer', name: 'Viewer' }]);

    const tampered = await acceptInviteRequest('northwind', {
      token: `${token.slice(0, -1)}${token.endsWith('A') ? 'B' : 'A'}`,
      name: 'Tampered User',
      password: 'TamperPass!123',
    });
    expect(tampered.status).toBe(400);
    expect(tampered.body.error.code).toBe('INVITE_INVALID');

    // Tokens are tenant-bound: a northwind token fails on the kestrel host.
    const crossInvite = await createInvite('cross@northwind.test', [roleIds.viewer]);
    expect(crossInvite.status).toBe(201);
    const crossData = crossInvite.body.data as CreateInviteResponse;
    const crossTenant = await acceptInviteRequest(
      'kestrel',
      { token: crossData.token, name: 'Cross Tenant', password: 'CrossPass!123' },
    );
    expect(crossTenant.status).toBe(400);
    expect(crossTenant.body.error.code).toBe('INVITE_INVALID');
    expect(
      await withKestrel((models) => models.Member.findOne({ email: 'cross@northwind.test' })),
    ).toBeNull();
    expect(
      (await acceptInviteRequest('northwind', {
        token: crossData.token,
        name: 'Cross Tenant',
        password: 'CrossPass!123',
      })).status,
    ).toBe(200);

    // Expired invites are hidden from the list and cannot be accepted.
    const expiring = await createInvite('expired@northwind.test', [roleIds.viewer]);
    const expiringData = expiring.body.data as CreateInviteResponse;
    await withNorthwind((models) =>
      models.Invite.updateOne(
        { _id: expiringData.inviteId },
        { $set: { expiresAt: new Date(Date.now() - 1000) } },
      ),
    );
    const list = await api('get', '/api/v1/invites', tokens.admin);
    expect((list.body.data as InviteDto[]).map((invite) => invite.email)).not.toContain(
      'expired@northwind.test',
    );
    const expiredAccept = await acceptInviteRequest('northwind', {
      token: expiringData.token,
      name: 'Expired User',
      password: 'ExpiredPass!123',
    });
    expect(expiredAccept.status).toBe(400);
    expect(expiredAccept.body.error.code).toBe('INVITE_INVALID');
  }, 30_000);

  it('accepts an existing global user only with the correct password', async () => {
    const created = await createInvite(EXISTING_EMAIL, [roleIds.manager]);
    expect(created.status).toBe(201);
    const { inviteId, token } = created.body.data as CreateInviteResponse;

    const wrongPassword = await acceptInviteRequest('northwind', {
      token,
      name: 'Impostor',
      password: 'WrongPass!123',
    });
    expect(wrongPassword.status).toBe(409);
    expect(wrongPassword.body.error.code).toBe('EMAIL_IN_USE');
    const stillPending = await withNorthwind((models) =>
      models.Invite.findById(inviteId).lean<InviteDoc>(),
    );
    expect(stillPending?.acceptedAt).toBeUndefined();
    expect(
      await withNorthwind((models) => models.Member.findOne({ email: EXISTING_EMAIL })),
    ).toBeNull();

    const accepted = await acceptInviteRequest('northwind', {
      token,
      password: PASSWORD,
    });
    expect(accepted.status).toBe(200);
    const acceptedData = accepted.body.data as AcceptInviteResponse;
    expect(acceptedData.user).toEqual({
      id: String(existingUserId),
      email: EXISTING_EMAIL,
      name: 'Existing Person',
    });
    expect(acceptedData.member.name).toBe('Existing Person');

    const { User } = getMasterModels();
    expect(await User.countDocuments({ email: EXISTING_EMAIL })).toBe(1);
    const member = await withNorthwind((models) =>
      models.Member.findOne({ email: EXISTING_EMAIL }).lean<MemberDoc>(),
    );
    expect(String(member?.userId)).toBe(String(existingUserId));
    expect(member?.roleIds.map(String)).toEqual([roleIds.manager]);
    expect(await auditActions()).toContain('invite.accepted');

    const reused = await acceptInviteRequest('northwind', {
      token,
      password: PASSWORD,
    });
    expect(reused.status).toBe(400);
    expect(reused.body.error.code).toBe('INVITE_INVALID');

    const tokenForExisting = await login('northwind', EXISTING_EMAIL, PASSWORD);
    expect((await api('get', '/api/v1/auth/me', tokenForExisting)).status).toBe(200);

    // If the email becomes a member before acceptance, the invite is rejected.
    const lateInvite = await createInvite('late.member@northwind.test', [roleIds.viewer]);
    expect(lateInvite.status).toBe(201);
    const lateData = lateInvite.body.data as CreateInviteResponse;
    const lateUser = await User.create({
      email: 'late.member@northwind.test',
      name: 'Late Member',
      passwordHash: await hashPassword('LatePass!123'),
    });
    await withNorthwind(async (models) => {
      await models.Member.create({
        userId: lateUser._id,
        email: 'late.member@northwind.test',
        name: 'Late Member',
        roleIds: [roleIds.viewer],
        status: 'active',
        tokenVersion: 1,
      });
    });
    const lateAccept = await acceptInviteRequest('northwind', {
      token: lateData.token,
      name: 'Late Member',
      password: 'LatePass!123',
    });
    expect(lateAccept.status).toBe(409);
    expect(lateAccept.body.error.code).toBe('ALREADY_MEMBER');
    const lateStored = await withNorthwind((models) =>
      models.Invite.findById(lateData.inviteId).lean<InviteDoc>(),
    );
    expect(lateStored?.acceptedAt).toBeUndefined();

    const invalidBody = await acceptInviteRequest('northwind', {
      token: lateData.token,
      name: 'Valid Name',
      password: 'Password!123',
      extra: true,
    });
    expect(invalidBody.status).toBe(422);
    expect(invalidBody.body.error.code).toBe('VALIDATION_ERROR');
  }, 30_000);

  it('reads and updates feature flags with cache invalidation, audit, and runtime gates', async () => {
    const initial = await api('get', '/api/v1/feature-flags', tokens.admin);
    expect(initial.status).toBe(200);
    const initialFlags = initial.body.data as FeatureFlagsDto;
    expect(initialFlags).toEqual({
      tasks: expect.objectContaining({
        key: 'tasks',
        label: 'Tasks',
        enabled: true,
      }),
      auditLog: expect.objectContaining({
        key: 'auditLog',
        label: 'Audit log',
        enabled: true,
      }),
      customBranding: expect.objectContaining({
        key: 'customBranding',
        label: 'Custom branding',
        enabled: true,
      }),
    });
    expect((await api('get', '/api/v1/feature-flags', tokens.manager)).status).toBe(200);
    const viewerDenied = await api('get', '/api/v1/feature-flags', tokens.viewer);
    expect(viewerDenied.status).toBe(403);
    expect(viewerDenied.body.error.details[0].required).toBe('featureFlag:read');

    const patched = await api('patch', '/api/v1/feature-flags', tokens.admin).send({
      tasks: false,
      auditLog: false,
    });
    expect(patched.status).toBe(200);
    const patchedFlags = patched.body.data as FeatureFlagsDto;
    expect(patchedFlags.tasks.enabled).toBe(false);
    expect(patchedFlags.auditLog.enabled).toBe(false);
    expect(patchedFlags.customBranding.enabled).toBe(true);

    const { Tenant } = getMasterModels();
    const northwindTenant = await Tenant.findOne({ slug: 'northwind' }).lean<TenantDoc>();
    expect(northwindTenant?.featureFlags).toEqual({
      tasks: false,
      auditLog: false,
      customBranding: true,
    });
    const flagAudit = await withNorthwind((models) =>
      models.TenantAuditLog.findOne({ action: 'featureFlag.updated' }).lean<TenantAuditLogDoc>(),
    );
    expect(flagAudit).toMatchObject({ action: 'featureFlag.updated', entityType: 'featureFlag' });
    expect(flagAudit?.summary).toContain('tasks=false');
    expect(flagAudit?.summary).toContain('auditLog=false');

    // Cache is invalidated, so the next request and /auth/me see the new values.
    const refreshed = await api('get', '/api/v1/feature-flags', tokens.admin);
    expect((refreshed.body.data as FeatureFlagsDto).tasks.enabled).toBe(false);
    const me = await api('get', '/api/v1/auth/me', tokens.admin);
    expect(me.status).toBe(200);
    expect(me.body.data.featureFlags).toEqual({
      tasks: false,
      auditLog: false,
      customBranding: true,
    });

    const tasksGate = await api('get', `/api/v1/tasks/${MISSING_ID}`, tokens.admin);
    expect(tasksGate.status).toBe(403);
    expect(tasksGate.body.error.code).toBe('FEATURE_DISABLED');
    expect(tasksGate.body.error.details[0]).toMatchObject({ field: 'flag', message: 'tasks' });

    for (const token of [tokens.admin, tokens.manager]) {
      const auditGate = await api('get', '/api/v1/audit-logs', token);
      expect(auditGate.status).toBe(403);
      expect(auditGate.body.error.code).toBe('FEATURE_DISABLED');
      expect(auditGate.body.error.details[0]).toMatchObject({
        field: 'flag',
        message: 'auditLog',
      });
    }

    // Another tenant's flags are independent.
    const kestrelFlags = await api(
      'get',
      '/api/v1/feature-flags',
      tokens.kestrelAdmin,
      'kestrel',
    );
    expect(kestrelFlags.status).toBe(200);
    const kestrelData = kestrelFlags.body.data as FeatureFlagsDto;
    expect(kestrelData.tasks.enabled).toBe(true);
    expect(kestrelData.auditLog.enabled).toBe(true);

    const reEnableAudit = await api('patch', '/api/v1/feature-flags', tokens.admin).send({
      auditLog: true,
    });
    expect(reEnableAudit.status).toBe(200);
    const managerAudit = await api('get', '/api/v1/audit-logs', tokens.manager);
    expect(managerAudit.status).toBe(403);
    expect(managerAudit.body.error.code).toBe('FORBIDDEN');
    expect(managerAudit.body.error.details[0].required).toBe('auditLog:read');
    expect((await api('get', '/api/v1/audit-logs', tokens.admin)).status).toBe(200);

    const reEnableTasks = await api('patch', '/api/v1/feature-flags', tokens.admin).send({
      tasks: true,
      customBranding: false,
    });
    expect(reEnableTasks.status).toBe(200);
    const tasksAfterEnable = await api('get', `/api/v1/tasks/${MISSING_ID}`, tokens.admin);
    expect(tasksAfterEnable.status).toBe(404);
    expect(tasksAfterEnable.body.error.code).toBe('NOT_FOUND');

    const managerPatch = await api('patch', '/api/v1/feature-flags', tokens.manager).send({
      tasks: false,
    });
    expect(managerPatch.status).toBe(403);
    expect(managerPatch.body.error.details[0].required).toBe('featureFlag:manage');

    for (const body of [{}, { tasks: 'false' }, { unknownFlag: true }]) {
      const res = await api('patch', '/api/v1/feature-flags', tokens.admin).send(body);
      expect(res.status).toBe(422);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
    }
    expect((await api('get', '/api/v1/feature-flags')).status).toBe(401);
  }, 30_000);

  it('paginates, filters, and isolates tenant audit logs', async () => {
    const base = Date.parse('2026-01-01T00:00:00.000Z');
    await withNorthwind(async (models) => {
      const rows = await models.TenantAuditLog.insertMany([
        {
          actorMemberId: memberIds.admin,
          actorEmail: ADMIN_EMAIL,
          action: 'role.created',
          entityType: 'role',
          entityId: 'role-0',
          summary: 'Role zero created',
        },
        {
          actorMemberId: memberIds.admin,
          actorEmail: ADMIN_EMAIL,
          action: 'role.updated',
          entityType: 'role',
          entityId: 'role-1',
          summary: 'Role one updated',
        },
        {
          actorMemberId: memberIds.admin,
          actorEmail: ADMIN_EMAIL,
          action: 'member.updated',
          entityType: 'member',
          entityId: memberIds.viewer,
          summary: 'Member updated',
        },
        {
          actorMemberId: memberIds.admin,
          actorEmail: ADMIN_EMAIL,
          action: 'invite.created',
          entityType: 'invite',
          entityId: 'invite-3',
          summary: 'Invite three created',
        },
        {
          actorMemberId: memberIds.admin,
          actorEmail: ADMIN_EMAIL,
          action: 'invite.created',
          entityType: 'invite',
          entityId: 'invite-4',
          summary: 'Invite four created',
        },
        {
          actorMemberId: memberIds.admin,
          actorEmail: ADMIN_EMAIL,
          action: 'featureFlag.updated',
          entityType: 'featureFlag',
          summary: 'Flags updated',
        },
      ]);
      for (let i = 0; i < rows.length; i += 1) {
        // Bypass Mongoose timestamps so the seeded rows get deterministic ordering.
        await models.TenantAuditLog.collection.updateOne(
          { _id: rows[i]!._id },
          { $set: { createdAt: new Date(base + i * 1000) } },
        );
      }
    });

    const all = await api('get', '/api/v1/audit-logs', tokens.admin);
    expect(all.status).toBe(200);
    expect(all.body.meta).toEqual({ page: 1, limit: 20, total: 6, totalPages: 1 });
    const allRows = all.body.data as AuditLogDto[];
    expect(allRows.map((row) => row.action)).toEqual([
      'featureFlag.updated',
      'invite.created',
      'invite.created',
      'member.updated',
      'role.updated',
      'role.created',
    ]);
    expect(allRows[5]).toMatchObject({
      actorMemberId: memberIds.admin,
      actorEmail: ADMIN_EMAIL,
      action: 'role.created',
      entityType: 'role',
      entityId: 'role-0',
      summary: 'Role zero created',
    });
    expect(new Date(allRows[0]!.createdAt).toISOString()).toBe(
      new Date(base + 5000).toISOString(),
    );

    const pageTwo = await api('get', '/api/v1/audit-logs?page=2&limit=2', tokens.admin);
    expect(pageTwo.status).toBe(200);
    expect(pageTwo.body.meta).toEqual({ page: 2, limit: 2, total: 6, totalPages: 3 });
    expect((pageTwo.body.data as AuditLogDto[]).map((row) => row.summary)).toEqual([
      'Invite three created',
      'Member updated',
    ]);

    const exact = await api('get', '/api/v1/audit-logs?action=invite.created', tokens.admin);
    expect(exact.status).toBe(200);
    expect(exact.body.meta).toMatchObject({ total: 2, totalPages: 1 });
    expect((exact.body.data as AuditLogDto[]).map((row) => row.summary)).toEqual([
      'Invite four created',
      'Invite three created',
    ]);

    const group = await api('get', '/api/v1/audit-logs?action=role', tokens.admin);
    expect(group.status).toBe(200);
    expect(group.body.meta).toMatchObject({ total: 2 });
    expect((group.body.data as AuditLogDto[]).map((row) => row.action)).toEqual([
      'role.updated',
      'role.created',
    ]);

    const exactSingle = await api(
      'get',
      '/api/v1/audit-logs?action=role.created',
      tokens.admin,
    );
    expect(exactSingle.body.meta).toMatchObject({ total: 1 });
    expect((exactSingle.body.data as AuditLogDto[])[0]?.summary).toBe('Role zero created');

    const none = await api('get', '/api/v1/audit-logs?action=unknown.action', tokens.admin);
    expect(none.status).toBe(200);
    expect(none.body.meta).toEqual({ page: 1, limit: 20, total: 0, totalPages: 0 });
    expect(none.body.data).toEqual([]);

    for (const query of ['limit=101', 'page=0', 'action=role.$ne', 'extra=1']) {
      const res = await api('get', `/api/v1/audit-logs?${query}`, tokens.admin);
      expect(res.status, query).toBe(422);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
    }
    expect((await api('get', '/api/v1/audit-logs')).status).toBe(401);

    const managerDenied = await api('get', '/api/v1/audit-logs', tokens.manager);
    expect(managerDenied.status).toBe(403);
    expect(managerDenied.body.error.code).toBe('FORBIDDEN');
    expect(managerDenied.body.error.details[0].required).toBe('auditLog:read');

    // A custom role granted auditLog:read can access the endpoint.
    const auditorRole = await api('post', '/api/v1/roles', tokens.admin).send({
      name: 'Auditor',
      permissions: ['auditLog:read'],
    });
    expect(auditorRole.status).toBe(201);
    const assign = await api('patch', `/api/v1/members/${memberIds.viewer}`, tokens.admin).send({
      roleIds: [auditorRole.body.data.id],
    });
    expect(assign.status).toBe(200);
    const auditorToken = await login('northwind', VIEWER_EMAIL);
    const auditor = await api('get', '/api/v1/audit-logs?limit=1', auditorToken);
    expect(auditor.status).toBe(200);
    expect(auditor.body.meta).toMatchObject({ page: 1, limit: 1 });
    expect(auditor.body.data).toHaveLength(1);

    // Tenant audit logs are physically isolated per database.
    await withKestrel(async (models) => {
      await models.TenantAuditLog.create({
        action: 'role.created',
        entityType: 'role',
        summary: 'Kestrel only',
      });
    });
    const kestrelLogs = await api(
      'get',
      '/api/v1/audit-logs',
      tokens.kestrelAdmin,
      'kestrel',
    );
    expect(kestrelLogs.status).toBe(200);
    expect(kestrelLogs.body.meta).toMatchObject({ total: 1 });
    expect((kestrelLogs.body.data as AuditLogDto[])[0]?.summary).toBe('Kestrel only');
  }, 30_000);
});
