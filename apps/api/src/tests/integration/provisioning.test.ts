import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../app.js';
import { closeMasterDb, connectMasterDb, getMasterModels, getMasterUri } from '../../db/master.js';
import { createTenantModels } from '../../db/tenantModels.js';
import { invalidateTenantCache } from '../../middleware/tenantContext.js';
import { cleanupStaleProvisioning, provisionTenant } from '../../modules/tenants/provisioning.service.js';

describe('tenant provisioning', () => {
  let mongod: MongoMemoryServer;
  const app = createApp({
    NODE_ENV: 'test',
    PORT: 4000,
    BASE_DOMAIN: 'lvh.me',
    MASTER_DB_NAME: 'tenantos_master_prov_test',
    LOG_LEVEL: 'silent',
    ACCESS_TOKEN_TTL: '15m',
    REFRESH_TOKEN_TTL_DAYS: 7,
    TRUST_PROXY: false,
    MAX_TENANT_CONNECTIONS: 20,
    TENANT_IDLE_TTL_MS: 600_000,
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
        primaryColor: '#6F5849',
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
    expect(masterTenant?.branding).toMatchObject({
      primaryColor: '#6F5849',
      secondaryColor: '#2B2119',
      accentColor: '#A78B71',
    });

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

  it('requires the existing password for an email that already has an account', async () => {
    const first = await provisionTenant(
      {
        slug: 'acme-one',
        name: 'Acme One',
        ownerName: 'Avery',
        ownerEmail: 'shared@acme.test',
        ownerPassword: 'Password!123',
      },
      'lvh.me',
    );
    expect(first.slug).toBe('acme-one');

    // Wrong password must not silently attach the existing identity to a new workspace.
    const wrong = await request(app)
      .post('/api/v1/public/tenants')
      .set('Host', 'lvh.me')
      .send({
        slug: 'acme-two',
        name: 'Acme Two',
        ownerName: 'Impostor',
        ownerEmail: 'shared@acme.test',
        ownerPassword: 'WrongPassword!9',
      });
    expect(wrong.status).toBe(409);
    expect(wrong.body.error.code).toBe('EMAIL_IN_USE');
    const { Tenant, User } = getMasterModels();
    expect(await Tenant.exists({ slug: 'acme-two' })).toBeNull();

    // Correct password reuses the same global user identity.
    const right = await request(app)
      .post('/api/v1/public/tenants')
      .set('Host', 'lvh.me')
      .send({
        slug: 'acme-three',
        name: 'Acme Three',
        ownerName: 'Avery',
        ownerEmail: 'shared@acme.test',
        ownerPassword: 'Password!123',
      });
    expect(right.status).toBe(201);
    expect(await User.countDocuments({ email: 'shared@acme.test' })).toBe(1);
  });

  it('maps concurrent duplicate-slug provisioning to 409 SLUG_TAKEN', async () => {
    const results = await Promise.allSettled([
      provisionTenant(
        {
          slug: 'race-co',
          name: 'Race Co',
          ownerName: 'One',
          ownerEmail: 'one@race.test',
          ownerPassword: 'Password!123',
        },
        'lvh.me',
      ),
      provisionTenant(
        {
          slug: 'race-co',
          name: 'Race Co 2',
          ownerName: 'Two',
          ownerEmail: 'two@race.test',
          ownerPassword: 'Password!123',
        },
        'lvh.me',
      ),
    ]);

    const fulfilled = results.filter((r) => r.status === 'fulfilled');
    const rejected = results.filter((r) => r.status === 'rejected') as PromiseRejectedResult[];
    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    expect((rejected[0]!.reason as { statusCode?: number }).statusCode).toBe(409);
    expect((rejected[0]!.reason as { code?: string }).code).toBe('SLUG_TAKEN');
  });

  it('cleans up only stale provisioning tenants and drops their databases', async () => {
    const { Tenant } = getMasterModels();
    const old = await Tenant.create({
      slug: 'stale-co',
      name: 'Stale Co',
      dbName: 'tenantos_stale_co',
      billingEmail: 'owner@stale.test',
      status: 'provisioning',
    });
    await Tenant.create({
      slug: 'fresh-co',
      name: 'Fresh Co',
      dbName: 'tenantos_fresh_co',
      billingEmail: 'owner@fresh.test',
      status: 'provisioning',
    });
    await Tenant.collection.updateOne(
      { _id: old._id },
      { $set: { createdAt: new Date(Date.now() - 30 * 60_000) } },
    );

    const staleConn = await mongoose
      .createConnection(getMasterUri(), { dbName: 'tenantos_stale_co' })
      .asPromise();
    await staleConn.collection('roles').insertOne({ key: 'admin' });

    try {
      const cleaned = await cleanupStaleProvisioning(10 * 60_000);
      expect(cleaned).toBe(1);
      expect(await Tenant.exists({ slug: 'stale-co' })).toBeNull();
      expect(await Tenant.exists({ slug: 'fresh-co' })).not.toBeNull();

      const collections = await staleConn.db!.listCollections().toArray();
      expect(collections).toHaveLength(0);
    } finally {
      await staleConn.close();
      // sanitizeFilter is global, so avoid `$in` in the cleanup filter.
      await Tenant.deleteMany({ slug: 'stale-co' });
      await Tenant.deleteMany({ slug: 'fresh-co' });
    }
  });
});
