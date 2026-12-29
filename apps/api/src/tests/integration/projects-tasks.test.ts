import {
  tenantDbName,
  type LoginResponse,
  type ProjectDto,
  type TaskDto,
} from '@tenantos/shared';
import { MongoMemoryServer } from 'mongodb-memory-server';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../app.js';
import { closeMasterDb, connectMasterDb, getMasterModels } from '../../db/master.js';
import type { TenantModels } from '../../db/tenantModels.js';
import { tenantPool } from '../../db/tenantPool.js';
import { hashPassword } from '../../lib/password.js';
import { invalidateTenantCache } from '../../middleware/tenantContext.js';
import { provisionTenant } from '../../modules/tenants/provisioning.service.js';

const PASSWORD = 'Password!123';
const ADMIN_EMAIL = 'admin@northwind.test';
const MANAGER_EMAIL = 'manager@northwind.test';
const VIEWER_EMAIL = 'viewer@northwind.test';
const INACTIVE_EMAIL = 'inactive@northwind.test';
const KESTREL_ADMIN_EMAIL = 'admin@kestrel.test';
const MISSING_ID = '0123456789abcdef01234567';

type Method = 'get' | 'post' | 'patch' | 'delete';

describe('projects and tasks API with RBAC, isolation, and feature flag gates', () => {
  let mongod: MongoMemoryServer;
  let northwindAdminMemberId = '';
  let northwindManagerMemberId = '';
  let northwindViewerMemberId = '';
  let northwindInactiveMemberId = '';
  let kestrelAdminMemberId = '';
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
    MASTER_DB_NAME: 'tenantos_master_projects_test',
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

  function createProject(
    key: string,
    name: string,
    description?: string,
    token: string = tokens.admin,
  ) {
    return api('post', '/api/v1/projects', token).send({
      key,
      name,
      ...(description !== undefined ? { description } : {}),
    });
  }

  function createTask(
    projectId: string,
    body: Record<string, unknown>,
    token: string = tokens.admin,
  ) {
    return api('post', `/api/v1/projects/${projectId}/tasks`, token).send(body);
  }

  async function withNorthwind<T>(fn: (models: TenantModels) => Promise<T>): Promise<T> {
    return tenantPool.withTenantDb(tenantDbName('northwind'), fn);
  }

  async function withKestrel<T>(fn: (models: TenantModels) => Promise<T>): Promise<T> {
    return tenantPool.withTenantDb(tenantDbName('kestrel'), fn);
  }

  async function login(slug: string, email: string): Promise<string> {
    const res = await request(app)
      .post('/api/v1/auth/login')
      .set('Host', `${slug}.lvh.me`)
      .send({ email, password: PASSWORD });
    expect(res.status).toBe(200);
    return (res.body.data as LoginResponse).accessToken;
  }

  beforeAll(async () => {
    mongod = await MongoMemoryServer.create();
    await connectMasterDb(mongod.getUri(), 'tenantos_master_projects_test');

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
    const inactiveUser = await User.create({
      email: INACTIVE_EMAIL,
      name: 'Northwind Inactive',
      passwordHash,
    });

    await withNorthwind(async (models) => {
      const roles = await models.Role.find({}).lean();
      const roleId = (key: string) => roles.find((role) => role.key === key)!._id;
      const adminMember = await models.Member.findOne({ email: ADMIN_EMAIL }).lean();
      northwindAdminMemberId = String(adminMember!._id);

      const managerMember = await models.Member.create({
        userId: managerUser._id,
        email: MANAGER_EMAIL,
        name: 'Northwind Manager',
        roleIds: [roleId('manager')],
        status: 'active',
        tokenVersion: 1,
      });
      const viewerMember = await models.Member.create({
        userId: viewerUser._id,
        email: VIEWER_EMAIL,
        name: 'Northwind Viewer',
        roleIds: [roleId('viewer')],
        status: 'active',
        tokenVersion: 1,
      });
      const inactiveMember = await models.Member.create({
        userId: inactiveUser._id,
        email: INACTIVE_EMAIL,
        name: 'Northwind Inactive',
        roleIds: [roleId('viewer')],
        status: 'suspended',
        tokenVersion: 1,
      });
      northwindManagerMemberId = String(managerMember._id);
      northwindViewerMemberId = String(viewerMember._id);
      northwindInactiveMemberId = String(inactiveMember._id);
    });

    await withKestrel(async (models) => {
      const adminMember = await models.Member.findOne({ email: KESTREL_ADMIN_EMAIL }).lean();
      kestrelAdminMemberId = String(adminMember!._id);
    });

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
    const { Tenant } = getMasterModels();
    await Tenant.updateOne({ slug: 'northwind' }, { $set: { 'featureFlags.tasks': true } });
    invalidateTenantCache();

    await withNorthwind(async (models) => {
      await Promise.all([
        models.Project.deleteMany({}),
        models.Task.deleteMany({}),
        models.TenantAuditLog.deleteMany({}),
      ]);
    });
    await withKestrel(async (models) => {
      await Promise.all([
        models.Project.deleteMany({}),
        models.Task.deleteMany({}),
        models.TenantAuditLog.deleteMany({}),
      ]);
    });
  });

  it('enforces authorize(permission) over project and task mutations (T5/AC17)', async () => {
    const projectRes = await createProject('OPS', 'Operations');
    expect(projectRes.status).toBe(201);
    const project = projectRes.body.data as ProjectDto;

    const taskRes = await createTask(project.id, { title: 'Review dispatch' });
    expect(taskRes.status).toBe(201);
    const task = taskRes.body.data as TaskDto;

    const denied: Array<[Method, string, Record<string, unknown> | undefined, string]> = [
      ['post', '/api/v1/projects', { key: 'NEW', name: 'New project' }, 'project:create'],
      ['patch', `/api/v1/projects/${project.id}`, { name: 'Changed' }, 'project:update'],
      ['delete', `/api/v1/projects/${project.id}`, undefined, 'project:delete'],
      [
        'post',
        `/api/v1/projects/${project.id}/tasks`,
        { title: 'Blocked task' },
        'task:create',
      ],
      ['patch', `/api/v1/tasks/${task.id}`, { status: 'done' }, 'task:update'],
      ['delete', `/api/v1/tasks/${task.id}`, undefined, 'task:delete'],
    ];

    for (const [method, path, body, required] of denied) {
      const req = api(method, path, tokens.viewer);
      const res = await (body !== undefined ? req.send(body) : req);
      expect(res.status, `${method} ${path}`).toBe(403);
      expect(res.body.error.code).toBe('FORBIDDEN');
      expect(res.body.error.message).toBe('You do not have permission to do that.');
      expect(res.body.error.details[0]).toMatchObject({
        field: 'required',
        required,
      });
      expect(res.body.data).toBeUndefined();
    }

    // Viewer keeps read access and no mutation leaked through.
    expect((await api('get', '/api/v1/projects', tokens.viewer)).status).toBe(200);
    expect((await api('get', `/api/v1/projects/${project.id}`, tokens.viewer)).status).toBe(200);
    expect(
      (await api('get', `/api/v1/projects/${project.id}/tasks`, tokens.viewer)).status,
    ).toBe(200);
    expect((await api('get', `/api/v1/tasks/${task.id}`, tokens.viewer)).status).toBe(200);
    const projectAfter = await api('get', `/api/v1/projects/${project.id}`, tokens.viewer);
    expect(projectAfter.body.data.name).toBe('Operations');
    const taskAfter = await api('get', `/api/v1/tasks/${task.id}`, tokens.viewer);
    expect(taskAfter.body.data.status).toBe('todo');

    // Manager can create/update/delete projects and tasks.
    const managerProjectRes = await createProject('MGR', 'Manager project', undefined, tokens.manager);
    expect(managerProjectRes.status).toBe(201);
    const managerProjectId = (managerProjectRes.body.data as ProjectDto).id;
    expect(
      (
        await api('patch', `/api/v1/projects/${managerProjectId}`, tokens.manager).send({
          name: 'Manager renamed',
        })
      ).status,
    ).toBe(200);
    const managerTaskRes = await createTask(
      managerProjectId,
      { title: 'Manager task' },
      tokens.manager,
    );
    expect(managerTaskRes.status).toBe(201);
    const managerTaskId = (managerTaskRes.body.data as TaskDto).id;
    expect(
      (
        await api('patch', `/api/v1/tasks/${managerTaskId}`, tokens.manager).send({
          status: 'in_review',
        })
      ).status,
    ).toBe(200);
    expect((await api('delete', `/api/v1/tasks/${managerTaskId}`, tokens.manager)).status).toBe(204);
    expect(
      (await api('delete', `/api/v1/projects/${managerProjectId}`, tokens.manager)).status,
    ).toBe(204);

    // Every protected route requires authentication and a tenant host.
    expect((await request(app).get('/api/v1/projects').set('Host', 'northwind.lvh.me')).status).toBe(
      401,
    );
    expect(
      (
        await request(app)
          .post('/api/v1/projects')
          .set('Host', 'northwind.lvh.me')
          .send({ key: 'NOAUTH', name: 'No auth' })
      ).status,
    ).toBe(401);
    expect((await request(app).get('/api/v1/projects').set('Host', 'lvh.me')).status).toBe(404);
  });

  it('supports project CRUD, filters, escaped search, pagination, and strict validation (T9)', async () => {
    const created = await createProject('  ops ', '  Operations Hub ', ' Dispatch planning ');
    expect(created.status).toBe(201);
    const project = created.body.data as ProjectDto;
    expect(project).toMatchObject({
      key: 'OPS',
      name: 'Operations Hub',
      description: 'Dispatch planning',
      status: 'active',
      createdByMemberId: northwindAdminMemberId,
    });
    expect(project.id).toMatch(/^[0-9a-f]{24}$/);
    expect(new Date(project.createdAt).toISOString()).toBe(project.createdAt);

    const duplicate = await createProject('ops', 'Duplicate key');
    expect(duplicate.status).toBe(409);
    expect(duplicate.body.error.code).toBe('CONFLICT');

    const secondRes = await createProject('BIL2', 'Billing Rollout', 'Invoices');
    expect(secondRes.status).toBe(201);
    const second = secondRes.body.data as ProjectDto;

    const archived = await api('patch', `/api/v1/projects/${second.id}`, tokens.admin).send({
      status: 'archived',
      description: 'Monthly invoices',
    });
    expect(archived.status).toBe(200);
    expect(archived.body.data).toMatchObject({
      status: 'archived',
      description: 'Monthly invoices',
    });

    const all = await api('get', '/api/v1/projects', tokens.viewer);
    expect(all.status).toBe(200);
    expect(all.body.meta).toEqual({ page: 1, limit: 20, total: 2, totalPages: 1 });
    expect((all.body.data as ProjectDto[]).map((p) => p.key).sort()).toEqual(['BIL2', 'OPS']);

    const active = await api('get', '/api/v1/projects?status=active', tokens.viewer);
    expect(active.body.meta.total).toBe(1);
    expect(active.body.data[0].key).toBe('OPS');

    const archivedList = await api('get', '/api/v1/projects?status=archived', tokens.viewer);
    expect(archivedList.body.meta.total).toBe(1);
    expect(archivedList.body.data[0].key).toBe('BIL2');

    const byName = await api('get', '/api/v1/projects?q=billing', tokens.viewer);
    expect(byName.body.meta.total).toBe(1);
    expect(byName.body.data[0].key).toBe('BIL2');

    const byKey = await api('get', '/api/v1/projects?q=ops', tokens.viewer);
    expect(byKey.body.meta.total).toBe(1);
    expect(byKey.body.data[0].key).toBe('OPS');

    // Regex metacharacters in q must be matched literally, not as a pattern.
    for (const literal of ['.*', '$ne']) {
      const regexInjection = await api(
        'get',
        `/api/v1/projects?q=${encodeURIComponent(literal)}`,
        tokens.viewer,
      );
      expect(regexInjection.status, literal).toBe(200);
      expect(regexInjection.body.meta.total, literal).toBe(0);
    }

    const firstPage = await api('get', '/api/v1/projects?limit=1&page=1', tokens.viewer);
    const secondPage = await api('get', '/api/v1/projects?limit=1&page=2', tokens.viewer);
    expect(firstPage.body.meta).toEqual({ page: 1, limit: 1, total: 2, totalPages: 2 });
    expect(secondPage.body.meta).toEqual({ page: 2, limit: 1, total: 2, totalPages: 2 });
    expect(firstPage.body.data).toHaveLength(1);
    expect(secondPage.body.data).toHaveLength(1);
    expect(firstPage.body.data[0].key).not.toBe(secondPage.body.data[0].key);

    const emptyFilters = await api(
      'get',
      '/api/v1/projects?status=&q=&page=&limit=',
      tokens.viewer,
    );
    expect(emptyFilters.status).toBe(200);
    expect(emptyFilters.body.meta).toEqual({ page: 1, limit: 20, total: 2, totalPages: 1 });

    for (const qs of [
      'status=paused',
      'limit=101',
      'page=0',
      'limit=abc',
      'unknown=1',
      'q[$ne]=x',
    ]) {
      const res = await api('get', `/api/v1/projects?${qs}`, tokens.admin);
      expect(res.status, qs).toBe(422);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
    }

    const extraBody = await api('post', '/api/v1/projects', tokens.admin).send({
      key: 'EXTRA',
      name: 'Extra field',
      taskSeq: 5,
    });
    expect(extraBody.status).toBe(422);
    expect(extraBody.body.error.code).toBe('VALIDATION_ERROR');

    const badKey = await createProject('1BAD', 'Bad key');
    expect(badKey.status).toBe(422);
    const shortName = await api('post', '/api/v1/projects', tokens.admin).send({
      key: 'SHORT',
      name: 'x',
    });
    expect(shortName.status).toBe(422);

    expect((await api('get', `/api/v1/projects/${project.id}`, tokens.viewer)).status).toBe(200);
    expect(
      (await api('patch', `/api/v1/projects/${project.id}`, tokens.admin).send({})).status,
    ).toBe(422);
    expect(
      (await api('patch', `/api/v1/projects/${project.id}`, tokens.admin).send({ taskSeq: 1 }))
        .status,
    ).toBe(422);
    expect((await api('get', '/api/v1/projects/not-an-id', tokens.admin)).status).toBe(422);
    expect((await api('get', `/api/v1/projects/${MISSING_ID}`, tokens.admin)).status).toBe(404);

    // Cross-tenant project ids are indistinguishable from missing ids.
    const crossTenantGet = await api(
      'get',
      `/api/v1/projects/${project.id}`,
      tokens.kestrelAdmin,
      'kestrel',
    );
    expect(crossTenantGet.status).toBe(404);
    expect(crossTenantGet.body.error.code).toBe('NOT_FOUND');

    const tokenOnWrongHost = await api(
      'get',
      `/api/v1/projects/${project.id}`,
      tokens.admin,
      'kestrel',
    );
    expect(tokenOnWrongHost.status).toBe(403);
    expect(tokenOnWrongHost.body.error.code).toBe('TENANT_MISMATCH');

    const kestrelList = await api('get', '/api/v1/projects', tokens.kestrelAdmin, 'kestrel');
    expect(kestrelList.status).toBe(200);
    expect(kestrelList.body.data).toEqual([]);
    expect(kestrelList.body.meta).toEqual({ page: 1, limit: 20, total: 0, totalPages: 0 });
  });

  it('deletes a project, cascades its tasks, and writes a tenant audit row', async () => {
    const projectRes = await createProject('DEL', 'Delete Me');
    const project = projectRes.body.data as ProjectDto;
    expect((await createTask(project.id, { title: 'Task one' })).status).toBe(201);
    expect((await createTask(project.id, { title: 'Task two' })).status).toBe(201);

    const deleted = await api('delete', `/api/v1/projects/${project.id}`, tokens.admin);
    expect(deleted.status).toBe(204);
    expect(deleted.text).toBe('');

    expect((await api('get', `/api/v1/projects/${project.id}`, tokens.admin)).status).toBe(404);
    expect(
      (await api('get', `/api/v1/projects/${project.id}/tasks`, tokens.admin)).status,
    ).toBe(404);
    expect((await api('delete', `/api/v1/projects/${project.id}`, tokens.admin)).status).toBe(404);
    expect((await api('delete', '/api/v1/projects/not-an-id', tokens.admin)).status).toBe(422);

    const counts = await withNorthwind(async (models) => ({
      tasks: await models.Task.countDocuments({}),
      audits: await models.TenantAuditLog.find({}).lean(),
    }));
    expect(counts.tasks).toBe(0);
    expect(counts.audits).toHaveLength(1);
    expect(counts.audits[0]).toMatchObject({
      action: 'project.deleted',
      entityType: 'project',
      entityId: project.id,
      actorEmail: ADMIN_EMAIL,
      summary: expect.stringContaining('DEL'),
    });
    expect(String(counts.audits[0]!.actorMemberId)).toBe(northwindAdminMemberId);
    expect(counts.audits[0]!.summary).toContain('2 task(s)');

    expect(await withKestrel((models) => models.TenantAuditLog.countDocuments({}))).toBe(0);
  });

  it('creates tasks with atomic per-project numbers and supports filters, updates, and deletes', async () => {
    const projectRes = await createProject('TSK', 'Task Board');
    const project = projectRes.body.data as ProjectDto;

    const firstRes = await createTask(project.id, {
      title: '  First task ',
      description: ' Details ',
      status: 'in_progress',
      priority: 'high',
      assigneeMemberId: northwindViewerMemberId,
      labels: ['api', 'billing'],
      dueDate: '2026-12-30',
    });
    expect(firstRes.status).toBe(201);
    const first = firstRes.body.data as TaskDto;
    expect(first).toMatchObject({
      projectId: project.id,
      number: 1,
      title: 'First task',
      description: 'Details',
      status: 'in_progress',
      priority: 'high',
      assigneeMemberId: northwindViewerMemberId,
      reporterMemberId: northwindAdminMemberId,
      labels: ['api', 'billing'],
    });
    expect(first.dueDate).toBe('2026-12-30T00:00:00.000Z');

    const secondRes = await createTask(project.id, { title: 'Second task' });
    expect(secondRes.status).toBe(201);
    const second = secondRes.body.data as TaskDto;
    expect(second).toMatchObject({
      number: 2,
      status: 'todo',
      priority: 'medium',
      description: '',
      labels: [],
    });
    expect(second.assigneeMemberId).toBeUndefined();
    expect(second.dueDate).toBeUndefined();

    // Invalid creates must not consume task numbers.
    for (const [body, field] of [
      [{ title: '' }, 'title'],
      [{ title: 'x'.repeat(141) }, 'title'],
      [{ title: 'Task', description: 'x'.repeat(5001) }, 'description'],
      [{ title: 'Task', labels: Array.from({ length: 11 }, (_, i) => `l${i}`) }, 'labels'],
      [{ title: 'Task', labels: ['x'.repeat(25)] }, 'labels'],
      [{ title: 'Task', dueDate: 'tomorrow' }, 'dueDate'],
      [{ title: 'Task', status: 'blocked' }, 'status'],
      [{ title: 'Task', number: 99 }, undefined],
      [{ title: 'Task', assigneeMemberId: northwindInactiveMemberId }, 'assigneeMemberId'],
      [{ title: 'Task', assigneeMemberId: kestrelAdminMemberId }, 'assigneeMemberId'],
      [{ title: 'Task', assigneeMemberId: MISSING_ID }, 'assigneeMemberId'],
    ] as Array<[Record<string, unknown>, string | undefined]>) {
      const res = await createTask(project.id, body);
      expect(res.status, JSON.stringify(body)).toBe(422);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
      if (field) {
        expect(
          res.body.error.details.some(
            (detail: { field?: string }) =>
              detail.field === field || detail.field?.startsWith(`${field}.`),
          ),
        ).toBe(true);
      }
    }
    const seqAfterInvalid = await withNorthwind(async (models) => {
      const doc = await models.Project.findById(project.id).lean();
      return doc?.taskSeq;
    });
    expect(seqAfterInvalid).toBe(2);

    // Concurrent creates get unique consecutive numbers.
    const bulk = await Promise.all(
      Array.from({ length: 8 }, (_, i) => createTask(project.id, { title: `Bulk ${i}` })),
    );
    const bulkNumbers = bulk.map((res) => {
      expect(res.status).toBe(201);
      return (res.body.data as TaskDto).number;
    });
    expect([...bulkNumbers].sort((a, b) => a - b)).toEqual([3, 4, 5, 6, 7, 8, 9, 10]);

    const list = await api('get', `/api/v1/projects/${project.id}/tasks`, tokens.viewer);
    expect(list.status).toBe(200);
    expect(list.body.meta).toEqual({ page: 1, limit: 20, total: 10, totalPages: 1 });
    expect((list.body.data as TaskDto[]).map((task) => task.number)).toEqual([
      1, 2, 3, 4, 5, 6, 7, 8, 9, 10,
    ]);

    const byStatus = await api(
      'get',
      `/api/v1/projects/${project.id}/tasks?status=in_progress`,
      tokens.viewer,
    );
    expect(byStatus.body.meta.total).toBe(1);
    expect(byStatus.body.data[0].id).toBe(first.id);

    const byPriority = await api(
      'get',
      `/api/v1/projects/${project.id}/tasks?priority=high`,
      tokens.viewer,
    );
    expect(byPriority.body.meta.total).toBe(1);
    expect(byPriority.body.data[0].id).toBe(first.id);

    const byAssignee = await api(
      'get',
      `/api/v1/projects/${project.id}/tasks?assignee=${northwindViewerMemberId}`,
      tokens.viewer,
    );
    expect(byAssignee.body.meta.total).toBe(1);
    expect(byAssignee.body.data[0].id).toBe(first.id);

    const combined = await api(
      'get',
      `/api/v1/projects/${project.id}/tasks?status=todo&priority=medium&limit=5&page=2`,
      tokens.viewer,
    );
    expect(combined.body.meta).toEqual({ page: 2, limit: 5, total: 9, totalPages: 2 });
    expect((combined.body.data as TaskDto[]).map((task) => task.number)).toEqual([7, 8, 9, 10]);

    const emptyTaskFilters = await api(
      'get',
      `/api/v1/projects/${project.id}/tasks?status=&priority=&assignee=&page=&limit=`,
      tokens.viewer,
    );
    expect(emptyTaskFilters.status).toBe(200);
    expect(emptyTaskFilters.body.meta.total).toBe(10);

    for (const qs of [
      'status=blocked',
      'priority=critical',
      'assignee=bad',
      'limit=101',
      'page=0',
      'extra=1',
    ]) {
      const res = await api(
        'get',
        `/api/v1/projects/${project.id}/tasks?${qs}`,
        tokens.admin,
      );
      expect(res.status, qs).toBe(422);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
    }

    expect((await api('get', `/api/v1/tasks/${first.id}`, tokens.viewer)).status).toBe(200);
    expect((await api('get', `/api/v1/tasks/${MISSING_ID}`, tokens.admin)).status).toBe(404);
    expect((await api('get', '/api/v1/tasks/not-an-id', tokens.admin)).status).toBe(422);

    const updated = await api('patch', `/api/v1/tasks/${first.id}`, tokens.admin).send({
      title: 'First task updated',
      description: 'Updated body',
      status: 'done',
      priority: 'urgent',
      labels: ['api'],
      assigneeMemberId: null,
      dueDate: null,
    });
    expect(updated.status).toBe(200);
    expect(updated.body.data).toMatchObject({
      title: 'First task updated',
      description: 'Updated body',
      status: 'done',
      priority: 'urgent',
      labels: ['api'],
    });
    expect(updated.body.data.assigneeMemberId).toBeUndefined();
    expect(updated.body.data.dueDate).toBeUndefined();

    const reassigned = await api('patch', `/api/v1/tasks/${first.id}`, tokens.admin).send({
      assigneeMemberId: northwindManagerMemberId,
      dueDate: '2027-01-15T09:30:00.000Z',
    });
    expect(reassigned.status).toBe(200);
    expect(reassigned.body.data.assigneeMemberId).toBe(northwindManagerMemberId);
    expect(reassigned.body.data.dueDate).toBe('2027-01-15T09:30:00.000Z');

    for (const [body, field] of [
      [{}, undefined],
      [{ projectId: project.id }, undefined],
      [{ reporterMemberId: northwindManagerMemberId }, undefined],
      [{ status: 'blocked' }, 'status'],
      [{ title: 'x'.repeat(141) }, 'title'],
      [{ labels: ['x'.repeat(25)] }, 'labels'],
      [{ dueDate: 'not-a-date' }, 'dueDate'],
      [{ assigneeMemberId: 'bad' }, 'assigneeMemberId'],
      [{ assigneeMemberId: northwindInactiveMemberId }, 'assigneeMemberId'],
      [{ assigneeMemberId: kestrelAdminMemberId }, 'assigneeMemberId'],
    ] as Array<[Record<string, unknown>, string | undefined]>) {
      const res = await api('patch', `/api/v1/tasks/${first.id}`, tokens.admin).send(body);
      expect(res.status, JSON.stringify(body)).toBe(422);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
      if (field) {
        expect(
          res.body.error.details.some(
            (detail: { field?: string }) =>
              detail.field === field || detail.field?.startsWith(`${field}.`),
          ),
        ).toBe(true);
      }
    }

    // Task ids from another tenant are invisible on Kestrel's host.
    const crossTask = await api('get', `/api/v1/tasks/${first.id}`, tokens.kestrelAdmin, 'kestrel');
    expect(crossTask.status).toBe(404);
    expect(crossTask.body.error.code).toBe('NOT_FOUND');
    const crossTaskList = await api(
      'get',
      `/api/v1/projects/${project.id}/tasks`,
      tokens.kestrelAdmin,
      'kestrel',
    );
    expect(crossTaskList.status).toBe(404);
    const wrongHostToken = await api('get', `/api/v1/tasks/${first.id}`, tokens.admin, 'kestrel');
    expect(wrongHostToken.status).toBe(403);
    expect(wrongHostToken.body.error.code).toBe('TENANT_MISMATCH');

    const deleted = await api('delete', `/api/v1/tasks/${second.id}`, tokens.admin);
    expect(deleted.status).toBe(204);
    expect((await api('get', `/api/v1/tasks/${second.id}`, tokens.admin)).status).toBe(404);
    expect((await api('delete', `/api/v1/tasks/${second.id}`, tokens.admin)).status).toBe(404);
    expect((await api('delete', '/api/v1/tasks/not-an-id', tokens.admin)).status).toBe(422);

    const afterDelete = await createTask(project.id, { title: 'After delete' });
    expect(afterDelete.status).toBe(201);
    expect((afterDelete.body.data as TaskDto).number).toBe(11);

    expect((await api('get', `/api/v1/projects/${MISSING_ID}/tasks`, tokens.admin)).status).toBe(404);
    expect(
      (
        await api('post', `/api/v1/projects/${MISSING_ID}/tasks`, tokens.admin).send({
          title: 'Orphan',
        })
      ).status,
    ).toBe(404);
  });

  it('blocks all task routes with 403 FEATURE_DISABLED when the tasks flag is off', async () => {
    const projectRes = await createProject('FLG', 'Feature Flagged');
    const project = projectRes.body.data as ProjectDto;
    const taskRes = await createTask(project.id, { title: 'Gated task' });
    const task = taskRes.body.data as TaskDto;

    const { Tenant } = getMasterModels();
    await Tenant.updateOne({ slug: 'northwind' }, { $set: { 'featureFlags.tasks': false } });
    invalidateTenantCache();

    const blocked: Array<[Method, string, Record<string, unknown> | undefined]> = [
      ['get', `/api/v1/projects/${project.id}/tasks`, undefined],
      ['post', `/api/v1/projects/${project.id}/tasks`, { title: 'Blocked task' }],
      ['get', `/api/v1/tasks/${task.id}`, undefined],
      ['patch', `/api/v1/tasks/${task.id}`, { status: 'done' }],
      ['delete', `/api/v1/tasks/${task.id}`, undefined],
    ];

    for (const [method, path, body] of blocked) {
      const req = api(method, path, tokens.admin);
      const res = await (body !== undefined ? req.send(body) : req);
      expect(res.status, `${method} ${path}`).toBe(403);
      expect(res.body.error.code).toBe('FEATURE_DISABLED');
    }

    // Projects remain available while tasks are disabled.
    expect((await api('get', '/api/v1/projects', tokens.admin)).status).toBe(200);
    expect((await api('get', `/api/v1/projects/${project.id}`, tokens.admin)).status).toBe(200);

    await Tenant.updateOne({ slug: 'northwind' }, { $set: { 'featureFlags.tasks': true } });
    invalidateTenantCache();
    expect(
      (await api('get', `/api/v1/projects/${project.id}/tasks`, tokens.admin)).status,
    ).toBe(200);
    expect((await api('get', `/api/v1/tasks/${task.id}`, tokens.admin)).status).toBe(200);
  });
});
