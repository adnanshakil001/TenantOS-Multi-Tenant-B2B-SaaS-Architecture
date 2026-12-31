import {
  SYSTEM_ROLES,
  tenantDbName,
  type LoginResponse,
  type MemberDto,
  type PermissionCatalogGroupDto,
  type RoleDto,
} from '@tenantos/shared';
import { MongoMemoryServer } from 'mongodb-memory-server';
import type { Types } from 'mongoose';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../app.js';
import { closeMasterDb, connectMasterDb, getMasterModels } from '../../db/master.js';
import type { MemberDoc, TenantAuditLogDoc, TenantModels } from '../../db/tenantModels.js';
import { tenantPool } from '../../db/tenantPool.js';
import { hashPassword } from '../../lib/password.js';
import { invalidateTenantCache } from '../../middleware/tenantContext.js';
import { provisionTenant } from '../../modules/tenants/provisioning.service.js';

const PASSWORD = 'Password!123';
const ADMIN_EMAIL = 'admin@northwind.test';
const MANAGER_EMAIL = 'manager@northwind.test';
const VIEWER_EMAIL = 'viewer@northwind.test';
const SECOND_ADMIN_EMAIL = 'second-admin@northwind.test';
const KESTREL_ADMIN_EMAIL = 'admin@kestrel.test';
const MISSING_ID = '0123456789abcdef01234567';

type Method = 'get' | 'post' | 'patch' | 'delete';
type BaselineKey = 'admin' | 'manager' | 'viewer' | 'secondAdmin';

describe('roles, permissions, and members admin API (P4a)', () => {
  let mongod: MongoMemoryServer;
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
    secondAdmin: '',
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
    MASTER_DB_NAME: 'tenantos_master_rbac_test',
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

  async function withNorthwind<T>(fn: (models: TenantModels) => Promise<T>): Promise<T> {
    return tenantPool.withTenantDb(tenantDbName('northwind'), fn);
  }

  async function login(slug: string, email: string): Promise<string> {
    const res = await request(app)
      .post('/api/v1/auth/login')
      .set('Host', `${slug}.lvh.me`)
      .send({ email, password: PASSWORD });
    expect(res.status).toBe(200);
    return (res.body.data as LoginResponse).accessToken;
  }

  async function auditActions(): Promise<string[]> {
    return withNorthwind(async (models) => {
      const rows = await models.TenantAuditLog.find({}).sort({ createdAt: 1 }).lean<TenantAuditLogDoc[]>();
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
      const secondAdminMember = await models.Member.create({
        userId: userIds.secondAdmin,
        email: SECOND_ADMIN_EMAIL,
        name: 'Second Admin',
        roleIds: [],
        status: 'suspended',
        tokenVersion: 1,
      });

      return {
        adminRoleId: String(adminRole._id),
        managerRoleId: String(managerRole._id),
        viewerRoleId: String(viewerRole._id),
        adminMemberId: String(adminMember._id),
        managerMemberId: String(managerMember._id),
        viewerMemberId: String(viewerMember._id),
        secondAdminMemberId: String(secondAdminMember._id),
      };
    });

    roleIds.admin = baseline.adminRoleId;
    roleIds.manager = baseline.managerRoleId;
    roleIds.viewer = baseline.viewerRoleId;
    memberIds.admin = baseline.adminMemberId;
    memberIds.manager = baseline.managerMemberId;
    memberIds.viewer = baseline.viewerMemberId;
    memberIds.secondAdmin = baseline.secondAdminMemberId;
  }

  beforeAll(async () => {
    mongod = await MongoMemoryServer.create();
    await connectMasterDb(mongod.getUri(), 'tenantos_master_rbac_test');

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
    const secondAdmin = await User.create({
      email: SECOND_ADMIN_EMAIL,
      name: 'Second Admin',
      passwordHash,
    });
    userIds.admin = admin!._id;
    userIds.manager = manager._id;
    userIds.viewer = viewer._id;
    userIds.secondAdmin = secondAdmin._id;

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
    invalidateTenantCache();
    await resetNorthwind();
    invalidateTenantCache();
  });

  it('serves the grouped permission catalog to role readers only', async () => {
    const res = await api('get', '/api/v1/permissions', tokens.admin);
    expect(res.status).toBe(200);
    const groups = res.body.data as PermissionCatalogGroupDto[];
    expect(Array.isArray(groups)).toBe(true);
    expect(groups.map((group) => group.resource)).toEqual([
      'project',
      'task',
      'member',
      'role',
      'branding',
      'billing',
      'featureFlag',
      'auditLog',
    ]);
    const projectGroup = groups.find((group) => group.resource === 'project')!;
    expect(projectGroup.label).toBe('Projects');
    expect(projectGroup.permissions).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          key: 'project:read',
          resource: 'project',
          action: 'read',
          label: 'View projects',
        }),
      ]),
    );
    expect(groups.flatMap((group) => group.permissions)).toHaveLength(20);

    expect((await api('get', '/api/v1/permissions', tokens.manager)).status).toBe(200);
    const denied = await api('get', '/api/v1/permissions', tokens.viewer);
    expect(denied.status).toBe(403);
    expect(denied.body.error.code).toBe('FORBIDDEN');
    expect(denied.body.error.details[0]).toMatchObject({
      field: 'required',
      required: 'role:read',
    });
    expect((await api('get', '/api/v1/permissions')).status).toBe(401);
  });

  it('supports custom role CRUD with catalog, wildcard, system-role, and in-use guardrails', async () => {
    const list = await api('get', '/api/v1/roles', tokens.admin);
    expect(list.status).toBe(200);
    const systemRoles = list.body.data as RoleDto[];
    expect(systemRoles.map((role) => role.key)).toEqual(
      expect.arrayContaining(['admin', 'manager', 'viewer']),
    );
    const adminRole = systemRoles.find((role) => role.key === 'admin')!;
    expect(adminRole).toMatchObject({ isSystem: true, permissions: ['*:*'], memberCount: 1 });
    expect(list.body.meta).toMatchObject({ page: 1, limit: 100, total: 3 });

    const created = await api('post', '/api/v1/roles', tokens.admin).send({
      name: 'Billing Manager',
      description: 'Handles invoices',
      permissions: ['billing:read', 'billing:manage', 'project:read', 'billing:read'],
    });
    expect(created.status).toBe(201);
    const role = created.body.data as RoleDto;
    expect(role).toMatchObject({
      key: 'billing-manager',
      name: 'Billing Manager',
      description: 'Handles invoices',
      permissions: ['billing:read', 'billing:manage', 'project:read'],
      isSystem: false,
      memberCount: 0,
    });
    expect(await auditActions()).toContain('role.created');

    const duplicate = await api('post', '/api/v1/roles', tokens.admin).send({
      name: 'Billing Manager',
      permissions: ['project:read'],
    });
    expect(duplicate.status).toBe(409);
    expect(duplicate.body.error.code).toBe('CONFLICT');

    for (const wildcard of ['*:*', 'project:*']) {
      const wildcardRes = await api('post', '/api/v1/roles', tokens.admin).send({
        name: `Wildcard ${wildcard}`,
        permissions: [wildcard],
      });
      expect(wildcardRes.status).toBe(422);
      expect(wildcardRes.body.error.code).toBe('WILDCARD_NOT_ALLOWED');
    }

    const unknownPermission = await api('post', '/api/v1/roles', tokens.admin).send({
      name: 'Unknown role',
      permissions: ['billing:approve'],
    });
    expect(unknownPermission.status).toBe(422);
    expect(unknownPermission.body.error.code).toBe('VALIDATION_ERROR');
    expect(unknownPermission.body.error.details[0].field).toBe('permissions');

    const invalidBody = await api('post', '/api/v1/roles', tokens.admin).send({
      name: 'X',
      permissions: [],
      isSystem: true,
    });
    expect(invalidBody.status).toBe(422);
    expect(invalidBody.body.error.code).toBe('VALIDATION_ERROR');

    expect(
      (
        await api('post', '/api/v1/roles', tokens.manager).send({
          name: 'Escalation',
          permissions: ['project:read'],
        })
      ).status,
    ).toBe(403);
    expect((await api('get', '/api/v1/roles', tokens.manager)).status).toBe(200);
    const viewerDenied = await api('get', '/api/v1/roles', tokens.viewer);
    expect(viewerDenied.status).toBe(403);
    expect(viewerDenied.body.error.details[0].required).toBe('role:read');

    const updated = await api('patch', `/api/v1/roles/${role.id}`, tokens.admin).send({
      name: 'Finance Manager',
      description: 'Updated scope',
      permissions: ['billing:read', 'project:read'],
    });
    expect(updated.status).toBe(200);
    expect(updated.body.data).toMatchObject({
      id: role.id,
      key: 'billing-manager',
      name: 'Finance Manager',
      description: 'Updated scope',
      permissions: ['billing:read', 'project:read'],
    });
    expect(await auditActions()).toContain('role.updated');

    const patchWildcard = await api('patch', `/api/v1/roles/${role.id}`, tokens.admin).send({
      permissions: ['*:*'],
    });
    expect(patchWildcard.status).toBe(422);
    expect(patchWildcard.body.error.code).toBe('WILDCARD_NOT_ALLOWED');

    const patchSystem = await api(
      'patch',
      `/api/v1/roles/${adminRole.id}`,
      tokens.admin,
    ).send({ name: 'Super Admin' });
    expect(patchSystem.status).toBe(409);
    expect(patchSystem.body.error.code).toBe('SYSTEM_ROLE_IMMUTABLE');

    const deleteSystem = await api('delete', `/api/v1/roles/${adminRole.id}`, tokens.admin);
    expect(deleteSystem.status).toBe(409);
    expect(deleteSystem.body.error.code).toBe('SYSTEM_ROLE_IMMUTABLE');

    expect(
      (await api('patch', `/api/v1/roles/${MISSING_ID}`, tokens.admin).send({ name: 'Ghost' }))
        .status,
    ).toBe(404);
    expect((await api('patch', '/api/v1/roles/not-an-id', tokens.admin).send({ name: 'Ghost' })).status).toBe(
      422,
    );
    expect((await api('patch', `/api/v1/roles/${role.id}`, tokens.admin).send({})).status).toBe(422);

    const assign = await api('patch', `/api/v1/members/${memberIds.viewer}`, tokens.admin).send({
      roleIds: [role.id],
    });
    expect(assign.status).toBe(200);
    expect((assign.body.data as MemberDto).roles).toEqual([
      { id: role.id, key: 'billing-manager', name: 'Finance Manager' },
    ]);

    const rolesAfterAssign = await api('get', '/api/v1/roles', tokens.admin);
    expect(
      (rolesAfterAssign.body.data as RoleDto[]).find((item) => item.id === role.id)?.memberCount,
    ).toBe(1);

    const inUse = await api('delete', `/api/v1/roles/${role.id}`, tokens.admin);
    expect(inUse.status).toBe(409);
    expect(inUse.body.error.code).toBe('ROLE_IN_USE');

    const unused = await api('post', '/api/v1/roles', tokens.admin).send({
      name: 'Disposable Role',
      permissions: ['project:read'],
    });
    expect(unused.status).toBe(201);
    const removed = await api('delete', `/api/v1/roles/${unused.body.data.id}`, tokens.admin);
    expect(removed.status).toBe(204);
    expect(await auditActions()).toContain('role.deleted');
    const finalList = await api('get', '/api/v1/roles', tokens.admin);
    expect(
      (finalList.body.data as RoleDto[]).some((item) => item.key === 'disposable-role'),
    ).toBe(false);
  }, 30_000);

  it('applies role permission edits immediately without re-login', async () => {
    const created = await api('post', '/api/v1/roles', tokens.admin).send({
      name: 'Task Operator',
      permissions: ['project:read'],
    });
    expect(created.status).toBe(201);
    const role = created.body.data as RoleDto;

    const assign = await api('patch', `/api/v1/members/${memberIds.viewer}`, tokens.admin).send({
      roleIds: [role.id],
    });
    expect(assign.status).toBe(200);
    const viewerToken = await login('northwind', VIEWER_EMAIL);

    expect((await api('get', '/api/v1/projects', viewerToken)).status).toBe(200);
    const deniedCreate = await api('post', '/api/v1/projects', viewerToken).send({
      key: 'OPS',
      name: 'Operations',
    });
    expect(deniedCreate.status).toBe(403);
    expect(deniedCreate.body.error.details[0].required).toBe('project:create');

    const grant = await api('patch', `/api/v1/roles/${role.id}`, tokens.admin).send({
      permissions: ['project:read', 'project:create'],
    });
    expect(grant.status).toBe(200);

    const allowedCreate = await api('post', '/api/v1/projects', viewerToken).send({
      key: 'OPS',
      name: 'Operations',
    });
    expect(allowedCreate.status).toBe(201);
    expect(allowedCreate.body.data.key).toBe('OPS');

    const revoke = await api('patch', `/api/v1/roles/${role.id}`, tokens.admin).send({
      permissions: ['project:read'],
    });
    expect(revoke.status).toBe(200);
    const deniedAfterRevoke = await api('post', '/api/v1/projects', viewerToken).send({
      key: 'SEC',
      name: 'Security',
    });
    expect(deniedAfterRevoke.status).toBe(403);
    expect(deniedAfterRevoke.body.error.details[0].required).toBe('project:create');
  }, 30_000);

  it('lists members with roles and paginates with strict query validation', async () => {
    const list = await api('get', '/api/v1/members', tokens.admin);
    expect(list.status).toBe(200);
    const members = list.body.data as MemberDto[];
    expect(list.body.meta).toMatchObject({ page: 1, limit: 20, total: 4, totalPages: 1 });
    expect(members).toHaveLength(4);

    const viewer = members.find((member) => member.email === VIEWER_EMAIL)!;
    expect(viewer).toMatchObject({
      name: 'Northwind Viewer',
      status: 'active',
      roleIds: [roleIds.viewer],
      roles: [{ id: roleIds.viewer, key: 'viewer', name: 'Viewer' }],
    });
    expect(viewer.joinedAt).toEqual(expect.any(String));
    expect(viewer.updatedAt).toEqual(expect.any(String));
    expect('tokenVersion' in viewer).toBe(false);

    const suspended = members.find((member) => member.email === SECOND_ADMIN_EMAIL)!;
    expect(suspended.status).toBe('suspended');

    expect((await api('get', '/api/v1/members', tokens.manager)).status).toBe(200);
    expect((await api('get', '/api/v1/members', tokens.viewer)).status).toBe(200);

    const pageTwo = await api('get', '/api/v1/members?page=2&limit=2', tokens.admin);
    expect(pageTwo.status).toBe(200);
    expect(pageTwo.body.meta).toMatchObject({ page: 2, limit: 2, total: 4, totalPages: 2 });
    expect(pageTwo.body.data).toHaveLength(2);

    for (const query of ['limit=101', 'page=0', 'status=active', 'foo=bar']) {
      const res = await api('get', `/api/v1/members?${query}`, tokens.admin);
      expect(res.status, query).toBe(422);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
    }
    expect((await api('get', '/api/v1/members')).status).toBe(401);

    const restrictedRole = await api('post', '/api/v1/roles', tokens.admin).send({
      name: 'Project only',
      permissions: ['project:read'],
    });
    await api('patch', `/api/v1/members/${memberIds.viewer}`, tokens.admin).send({
      roleIds: [restrictedRole.body.data.id],
    });
    const restrictedToken = await login('northwind', VIEWER_EMAIL);
    const denied = await api('get', '/api/v1/members', restrictedToken);
    expect(denied.status).toBe(403);
    expect(denied.body.error.details[0].required).toBe('member:read');
  }, 30_000);

  it('updates member roles and status, bumps tokenVersion, validates roleIds, and audits', async () => {
    const patch = await api('patch', `/api/v1/members/${memberIds.viewer}`, tokens.admin).send({
      roleIds: [roleIds.manager, roleIds.viewer, roleIds.manager],
    });
    expect(patch.status).toBe(200);
    const updated = patch.body.data as MemberDto;
    expect(updated.roleIds).toEqual([roleIds.manager, roleIds.viewer]);
    expect(updated.roles.map((role) => role.key)).toEqual(['manager', 'viewer']);
    expect(updated.status).toBe('active');
    expect(await auditActions()).toContain('member.updated');

    const storedAfterPatch = await withNorthwind((models) =>
      models.Member.findById(memberIds.viewer).lean<MemberDoc>(),
    );
    expect(storedAfterPatch?.tokenVersion).toBe(2);

    const oldViewerToken = await api('get', '/api/v1/auth/me', tokens.viewer);
    expect(oldViewerToken.status).toBe(401);
    expect(oldViewerToken.body.error.code).toBe('SESSION_REVOKED');

    const managerViewerToken = await login('northwind', VIEWER_EMAIL);
    const createProject = await api('post', '/api/v1/projects', managerViewerToken).send({
      key: 'NEW',
      name: 'New project',
    });
    expect(createProject.status).toBe(201);

    const suspend = await api('patch', `/api/v1/members/${memberIds.viewer}`, tokens.admin).send({
      status: 'suspended',
    });
    expect(suspend.status).toBe(200);
    expect((suspend.body.data as MemberDto).status).toBe('suspended');

    const suspendedLogin = await request(app)
      .post('/api/v1/auth/login')
      .set('Host', 'northwind.lvh.me')
      .send({ email: VIEWER_EMAIL, password: PASSWORD });
    expect(suspendedLogin.status).toBe(401);
    expect(suspendedLogin.body.error.code).toBe('INVALID_CREDENTIALS');

    const revoked = await api('get', '/api/v1/projects', managerViewerToken);
    expect(revoked.status).toBe(401);
    expect(revoked.body.error.code).toBe('SESSION_REVOKED');

    const reactivate = await api('patch', `/api/v1/members/${memberIds.viewer}`, tokens.admin).send({
      status: 'active',
    });
    expect(reactivate.status).toBe(200);
    const reactivatedLogin = await login('northwind', VIEWER_EMAIL);
    expect((await api('get', '/api/v1/auth/me', reactivatedLogin)).status).toBe(200);

    const invalidRole = await api('patch', `/api/v1/members/${memberIds.viewer}`, tokens.admin).send({
      roleIds: [MISSING_ID],
    });
    expect(invalidRole.status).toBe(422);
    expect(invalidRole.body.error.code).toBe('VALIDATION_ERROR');
    expect(invalidRole.body.error.details[0].field).toBe('roleIds');

    const emptyRoles = await api('patch', `/api/v1/members/${memberIds.viewer}`, tokens.admin).send({
      roleIds: [],
    });
    expect(emptyRoles.status).toBe(422);

    const unknownField = await api('patch', `/api/v1/members/${memberIds.viewer}`, tokens.admin).send({
      email: 'hijack@northwind.test',
    });
    expect(unknownField.status).toBe(422);

    expect(
      (await api('patch', `/api/v1/members/${memberIds.viewer}`, tokens.admin).send({})).status,
    ).toBe(422);
    expect(
      (await api('patch', `/api/v1/members/${MISSING_ID}`, tokens.admin).send({ status: 'active' }))
        .status,
    ).toBe(404);
    expect(
      (await api('patch', '/api/v1/members/not-an-id', tokens.admin).send({ status: 'active' })).status,
    ).toBe(422);

    const managerDenied = await api(
      'patch',
      `/api/v1/members/${memberIds.viewer}`,
      tokens.manager,
    ).send({ status: 'suspended' });
    expect(managerDenied.status).toBe(403);
    expect(managerDenied.body.error.details[0].required).toBe('member:manage');
    const viewerDenied = await api(
      'delete',
      `/api/v1/members/${memberIds.manager}`,
      reactivatedLogin,
    );
    expect(viewerDenied.status).toBe(403);
    expect(viewerDenied.body.error.details[0].required).toBe('member:manage');
  }, 30_000);

  it('guards the last active admin and blocks self-demotion, self-suspension, and self-removal', async () => {
    const demoteSelf = await api('patch', `/api/v1/members/${memberIds.admin}`, tokens.admin).send({
      roleIds: [roleIds.manager],
    });
    expect(demoteSelf.status).toBe(409);
    expect(demoteSelf.body.error.code).toBe('LAST_ADMIN_REQUIRED');

    const suspendSelf = await api(
      'patch',
      `/api/v1/members/${memberIds.admin}`,
      tokens.admin,
    ).send({ status: 'suspended' });
    expect(suspendSelf.status).toBe(409);
    expect(suspendSelf.body.error.code).toBe('LAST_ADMIN_REQUIRED');

    const deleteSelf = await api('delete', `/api/v1/members/${memberIds.admin}`, tokens.admin);
    expect(deleteSelf.status).toBe(409);
    expect(deleteSelf.body.error.code).toBe('LAST_ADMIN_REQUIRED');

    expect(await auditActions()).not.toContain('member.updated');
    expect(await auditActions()).not.toContain('member.deleted');
    const unchanged = await withNorthwind((models) =>
      models.Member.findById(memberIds.admin).lean<MemberDoc>(),
    );
    expect(unchanged?.status).toBe('active');
    expect(unchanged?.tokenVersion).toBe(1);
    expect(unchanged?.roleIds.map(String)).toEqual([roleIds.admin]);

    const activateSecond = await api(
      'patch',
      `/api/v1/members/${memberIds.secondAdmin}`,
      tokens.admin,
    ).send({ roleIds: [roleIds.admin], status: 'active' });
    expect(activateSecond.status).toBe(200);
    const secondToken = await login('northwind', SECOND_ADMIN_EMAIL);

    const selfSuspendWithPeer = await api(
      'patch',
      `/api/v1/members/${memberIds.admin}`,
      tokens.admin,
    ).send({ status: 'suspended' });
    expect(selfSuspendWithPeer.status).toBe(409);
    expect(selfSuspendWithPeer.body.error.code).toBe('CONFLICT');

    const selfDemoteWithPeer = await api(
      'patch',
      `/api/v1/members/${memberIds.admin}`,
      tokens.admin,
    ).send({ roleIds: [roleIds.manager] });
    expect(selfDemoteWithPeer.status).toBe(409);
    expect(selfDemoteWithPeer.body.error.code).toBe('CONFLICT');

    const selfDeleteWithPeer = await api(
      'delete',
      `/api/v1/members/${memberIds.admin}`,
      tokens.admin,
    );
    expect(selfDeleteWithPeer.status).toBe(409);
    expect(selfDeleteWithPeer.body.error.code).toBe('CONFLICT');

    const suspendOtherAdmin = await api(
      'patch',
      `/api/v1/members/${memberIds.secondAdmin}`,
      tokens.admin,
    ).send({ status: 'suspended' });
    expect(suspendOtherAdmin.status).toBe(200);
    expect((suspendOtherAdmin.body.data as MemberDto).status).toBe('suspended');
    expect((await api('get', '/api/v1/auth/me', secondToken)).status).toBe(401);

    // A suspended admin no longer satisfies the last-admin requirement.
    const demoteLastActive = await api(
      'patch',
      `/api/v1/members/${memberIds.admin}`,
      tokens.admin,
    ).send({ roleIds: [roleIds.manager] });
    expect(demoteLastActive.status).toBe(409);
    expect(demoteLastActive.body.error.code).toBe('LAST_ADMIN_REQUIRED');

    const deleteSuspendedAdmin = await api(
      'delete',
      `/api/v1/members/${memberIds.secondAdmin}`,
      tokens.admin,
    );
    expect(deleteSuspendedAdmin.status).toBe(204);
    expect(await auditActions()).toContain('member.deleted');
  }, 30_000);

  it('removes members, audits deletion, and keeps tenant role/member operations isolated', async () => {
    const remove = await api('delete', `/api/v1/members/${memberIds.viewer}`, tokens.admin);
    expect(remove.status).toBe(204);
    expect(remove.body).toEqual({});

    const list = await api('get', '/api/v1/members', tokens.admin);
    expect((list.body.data as MemberDto[]).some((member) => member.email === VIEWER_EMAIL)).toBe(
      false,
    );
    const audit = await withNorthwind((models) =>
      models.TenantAuditLog.findOne({ action: 'member.deleted' }).lean<TenantAuditLogDoc>(),
    );
    expect(audit).toMatchObject({
      action: 'member.deleted',
      entityType: 'member',
      entityId: memberIds.viewer,
    });

    expect((await api('get', '/api/v1/auth/me', tokens.viewer)).status).toBe(401);
    const loginAfterDelete = await request(app)
      .post('/api/v1/auth/login')
      .set('Host', 'northwind.lvh.me')
      .send({ email: VIEWER_EMAIL, password: PASSWORD });
    expect(loginAfterDelete.status).toBe(401);

    expect((await api('delete', `/api/v1/members/${memberIds.viewer}`, tokens.admin)).status).toBe(
      404,
    );
    expect((await api('delete', '/api/v1/members/not-an-id', tokens.admin)).status).toBe(422);
    const managerDenied = await api(
      'delete',
      `/api/v1/members/${memberIds.manager}`,
      tokens.manager,
    );
    expect(managerDenied.status).toBe(403);
    expect(managerDenied.body.error.details[0].required).toBe('member:manage');

    const northwindRole = await api('post', '/api/v1/roles', tokens.admin).send({
      name: 'Northwind Only',
      permissions: ['project:read'],
    });
    expect(northwindRole.status).toBe(201);
    const kestrelRole = await api('post', '/api/v1/roles', tokens.kestrelAdmin, 'kestrel').send({
      name: 'Kestrel Only',
      permissions: ['project:read'],
    });
    expect(kestrelRole.status).toBe(201);

    const kestrelList = await api('get', '/api/v1/roles', tokens.kestrelAdmin, 'kestrel');
    const kestrelKeys = (kestrelList.body.data as RoleDto[]).map((role) => role.key);
    expect(kestrelKeys).toContain('kestrel-only');
    expect(kestrelKeys).not.toContain('northwind-only');

    const crossTenantPatch = await api(
      'patch',
      `/api/v1/roles/${northwindRole.body.data.id}`,
      tokens.kestrelAdmin,
      'kestrel',
    ).send({ name: 'Cross tenant' });
    expect(crossTenantPatch.status).toBe(404);
    expect(crossTenantPatch.body.error.code).toBe('NOT_FOUND');

    const crossTenantDelete = await api(
      'delete',
      `/api/v1/members/${memberIds.manager}`,
      tokens.kestrelAdmin,
      'kestrel',
    );
    expect(crossTenantDelete.status).toBe(404);

    const mismatchedHost = await api(
      'get',
      '/api/v1/roles',
      tokens.admin,
      'kestrel',
    );
    expect(mismatchedHost.status).toBe(403);
    expect(mismatchedHost.body.error.code).toBe('TENANT_MISMATCH');
  }, 30_000);
});
