import { MongoMemoryServer } from 'mongodb-memory-server';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../app.js';
import { closeMasterDb, connectMasterDb, getMasterModels } from '../../db/master.js';
import { invalidateTenantCache } from '../../middleware/tenantContext.js';

describe('tenantContext & public routes', () => {
  let mongod: MongoMemoryServer;
  const app = createApp({
    NODE_ENV: 'test',
    PORT: 4000,
    BASE_DOMAIN: 'lvh.me',
    MASTER_DB_NAME: 'tenantos_master_test',
    LOG_LEVEL: 'silent',
    ACCESS_TOKEN_TTL: '15m',
    REFRESH_TOKEN_TTL_DAYS: 7,
    TRUST_PROXY: false,
    MAX_TENANT_CONNECTIONS: 20,
    TENANT_IDLE_TTL_MS: 600_000,
  });

  beforeAll(async () => {
    mongod = await MongoMemoryServer.create();
    await connectMasterDb(mongod.getUri(), 'tenantos_master_test');
  }, 60_000);

  afterAll(async () => {
    await closeMasterDb();
    await mongod.stop();
  });

  beforeEach(async () => {
    invalidateTenantCache();
    const { Tenant } = getMasterModels();
    await Tenant.deleteMany({});
  });

  it('reports ready with pool stats when Master DB is connected', async () => {
    const res = await request(app).get('/api/v1/ready').set('Host', 'lvh.me');
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ ok: true, db: 'up' });
    expect(res.body.data.pool).toMatchObject({
      maxConnections: 20,
      idleTtlMs: 600_000,
    });
    expect(typeof res.body.data.pool.size).toBe('number');
    expect(typeof res.body.data.pool.totalInFlight).toBe('number');
    // Never leak tenant identifiers through readiness.
    expect(res.body.data.pool.entries).toBeUndefined();
  });

  it('checks slug availability on root host only', async () => {
    const { Tenant } = getMasterModels();
    await Tenant.create({
      slug: 'northwind',
      name: 'Northwind',
      dbName: 'tenantos_northwind',
      billingEmail: 'owner@northwind.test',
      status: 'active',
    });

    const free = await request(app)
      .get('/api/v1/public/tenants/check-slug?slug=kestrel')
      .set('Host', 'lvh.me:5173');
    expect(free.status).toBe(200);
    expect(free.body.data).toEqual({ available: true });

    const taken = await request(app)
      .get('/api/v1/public/tenants/check-slug?slug=northwind')
      .set('Host', 'lvh.me');
    expect(taken.status).toBe(200);
    expect(taken.body.data).toEqual({ available: false, reason: 'taken' });

    const reserved = await request(app)
      .get('/api/v1/public/tenants/check-slug?slug=admin')
      .set('Host', 'lvh.me');
    expect(reserved.status).toBe(200);
    expect(reserved.body.data).toEqual({ available: false, reason: 'reserved' });

    const onTenant = await request(app)
      .get('/api/v1/public/tenants/check-slug?slug=newco')
      .set('Host', 'northwind.lvh.me');
    expect(onTenant.status).toBe(404);
  });

  it('returns public branding without leaking internal fields and ignores X-Tenant-Slug', async () => {
    const { Tenant } = getMasterModels();
    await Tenant.create([
      {
        slug: 'northwind',
        name: 'Northwind Co',
        dbName: 'tenantos_northwind',
        billingEmail: 'owner@northwind.test',
        status: 'active',
        branding: {
          primaryColor: '#6F5849',
          secondaryColor: '#2B2119',
          accentColor: '#A78B71',
          logoUrl: '',
          tagline: 'Ship faster',
          borderRadius: 10,
        },
      },
      {
        slug: 'kestrel',
        name: 'Kestrel Labs',
        dbName: 'tenantos_kestrel',
        billingEmail: 'owner@kestrel.test',
        status: 'active',
      },
    ]);

    const res = await request(app)
      .get('/api/v1/public/tenant-config')
      .set('Host', 'northwind.lvh.me:5173')
      .set('X-Tenant-Slug', 'kestrel');

    expect(res.status).toBe(200);
    expect(res.body.data.slug).toBe('northwind');
    expect(res.body.data.name).toBe('Northwind Co');
    expect(res.body.data.branding.primaryColor).toBe('#6F5849');
    expect(res.body.data.dbName).toBeUndefined();
    expect(res.body.data.billingEmail).toBeUndefined();
    expect(res.headers['cache-control']).toBe('no-store');
  });

  it('returns 404 for unknown/multi-level hosts and 403 for suspended tenants', async () => {
    const { Tenant } = getMasterModels();
    await Tenant.create({
      slug: 'paused',
      name: 'Paused Inc',
      dbName: 'tenantos_paused',
      billingEmail: 'owner@paused.test',
      status: 'suspended',
    });

    const missing = await request(app)
      .get('/api/v1/public/tenant-config')
      .set('Host', 'ghost.lvh.me');
    expect(missing.status).toBe(404);
    expect(missing.body.error.code).toBe('TENANT_NOT_FOUND');

    const multi = await request(app)
      .get('/api/v1/public/tenant-config')
      .set('Host', 'a.b.lvh.me');
    expect(multi.status).toBe(404);

    const suspended = await request(app)
      .get('/api/v1/public/tenant-config')
      .set('Host', 'paused.lvh.me');
    expect(suspended.status).toBe(403);
    expect(suspended.body.error.code).toBe('TENANT_SUSPENDED');
  });
});
