import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../app.js';
import { closeMasterDb, connectMasterDb, getMasterModels, getMasterUri } from '../../db/master.js';
import { createTenantModels } from '../../db/tenantModels.js';
import { invalidateTenantCache } from '../../middleware/tenantContext.js';
import { provisionTenant } from '../../modules/tenants/provisioning.service.js';

describe('tenant provisioning', () => {
  let mongod: MongoMemoryServer;
  const app = createApp({
    NODE_ENV: 'test',
    PORT: 4000,
    BASE_DOMAIN: 'lvh.me',
    MASTER_DB_NAME: 'tenantos_master_prov_test',
    LOG_LEVEL: 'silent',
  });

  beforeAll(async () => {
    mongod = await MongoMemoryServer.create();
    await connectMasterDb(mongod.getUri(), 'tenantos_master_prov_test');
  }, 60_000);

  afterAll(async () => {
    await closeMasterDb();
    await mongod.stop();
  });

  beforeEach(async () => {
    invalidateTenantCache();
    const { Tenant, User } = getMasterModels();
    await Tenant.deleteMany({});
    await User.deleteMany({});
  });

  it('provisions a new workspace with isolated tenant DB, system roles, and admin member', async () => {
    const res = await request(app)
      .post('/api/v1/public/tenants')
      .set('Host', 'lvh.me:5173')
      .send({
        slug: 'stark',
        name: 'Stark Industries',
        ownerName: 'Tony Stark',
        ownerEmail: 'tony@stark.test',
        ownerPassword: 'Password!123',
        primaryColor: '#4338CA',
      });

    expect(res.status).toBe(201);
    expect(res.body.data).toEqual({
      slug: 'stark',
      name: 'Stark Industries',
      url: 'http://stark.lvh.me:5173',
    });

    const { Tenant, User } = getMasterModels();
    const masterTenant = await Tenant.findOne({ slug: 'stark' }).lean();
    expect(masterTenant?.status).toBe('active');
    expect(masterTenant?.dbName).toBe('tenantos_stark');

    const user = await User.findOne({ email: 'tony@stark.test' }).lean();
    expect(user).toBeTruthy();

    const tenantConn = await mongoose
      .createConnection(getMasterUri(), { dbName: 'tenantos_stark' })
      .asPromise();
    try {
      const models = createTenantModels(tenantConn);
      const roles = await models.Role.find({}).lean();
      expect(roles.map((r) => r.key).sort()).toEqual(['admin', 'manager', 'viewer']);

      const members = await models.Member.find({}).lean();
      expect(members).toHaveLength(1);
      expect(members[0]?.email).toBe('tony@stark.test');
      expect(members[0]?.status).toBe('active');
    } finally {
      await tenantConn.dropDatabase();
      await tenantConn.close();
    }
  });

  it('rejects duplicate, reserved, invalid slugs and tenant-host calls', async () => {
    await provisionTenant(
      {
        slug: 'northwind',
        name: 'Northwind',
        ownerName: 'Avery',
        ownerEmail: 'a@northwind.test',
        ownerPassword: 'Password!123',
      },
      'lvh.me',
    );

    const dup = await request(app)
      .post('/api/v1/public/tenants')
      .set('Host', 'lvh.me')
      .send({
        slug: 'northwind',
        name: 'Northwind 2',
        ownerName: 'Bob',
        ownerEmail: 'b@northwind.test',
        ownerPassword: 'Password!123',
      });
    expect(dup.status).toBe(409);
    expect(dup.body.error.code).toBe('SLUG_TAKEN');

    const reserved = await request(app)
      .post('/api/v1/public/tenants')
      .set('Host', 'lvh.me')
      .send({
        slug: 'admin',
        name: 'Admin Co',
        ownerName: 'Bob',
        ownerEmail: 'b@admin.test',
        ownerPassword: 'Password!123',
      });
    expect(reserved.status).toBe(409);
    expect(reserved.body.error.code).toBe('SLUG_RESERVED');

    const invalid = await request(app)
      .post('/api/v1/public/tenants')
      .set('Host', 'lvh.me')
      .send({
        slug: 'ab',
        name: 'AB',
        ownerName: 'Bob',
        ownerEmail: 'b@ab.test',
        ownerPassword: 'Password!123',
      });
    expect(invalid.status).toBe(422);
    expect(invalid.body.error.code).toBe('SLUG_INVALID');

    const wrongHost = await request(app)
      .post('/api/v1/public/tenants')
      .set('Host', 'northwind.lvh.me')
      .send({
        slug: 'another',
        name: 'Another',
        ownerName: 'Bob',
        ownerEmail: 'b@another.test',
        ownerPassword: 'Password!123',
      });
    expect(wrongHost.status).toBe(404);
  });

  it('rolls back master tenant and drops tenant DB if provisioning fails midway', async () => {
    await expect(
      provisionTenant(
        {
          slug: 'broken-co',
          name: 'Broken Co',
          ownerName: 'Fail',
          ownerEmail: 'fail@broken.test',
          ownerPassword: 'Password!123',
        },
        'lvh.me',
        {
          afterRolesSeeded: async () => {
            throw new Error('Simulated crash mid-provisioning');
          },
        },
      ),
    ).rejects.toThrow('Simulated crash mid-provisioning');

    const { Tenant } = getMasterModels();
    const leftover = await Tenant.findOne({ slug: 'broken-co' }).lean();
    expect(leftover).toBeNull();

    const checkConn = await mongoose
      .createConnection(getMasterUri(), { dbName: 'tenantos_broken_co' })
      .asPromise();
    try {
      const collections = await checkConn.db!.listCollections().toArray();
      expect(collections).toHaveLength(0);
    } finally {
      await checkConn.close();
    }
  });
});
