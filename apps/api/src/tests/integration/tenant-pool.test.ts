import type { Connection } from 'mongoose';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { tenantDbName } from '@tenantos/shared';
import { closeMasterDb, connectMasterDb, getMasterUri } from '../../db/master.js';
import { createTenantPool } from '../../db/tenantPool.js';
import { createTenantModels } from '../../db/tenantModels.js';

const DB_A = tenantDbName('alpha-co');
const DB_B = tenantDbName('beta-co');
const DB_C = tenantDbName('gamma-co');
const MASTER_DB = 'tenantos_master_pool_test';

describe('bounded LRU tenantPool', () => {
  let mongod: MongoMemoryServer;

  beforeAll(async () => {
    mongod = await MongoMemoryServer.create();
    await connectMasterDb(mongod.getUri(), MASTER_DB);

    const seed = async (dbName: string, key: string, name: string): Promise<void> => {
      const conn = await mongoose.createConnection(getMasterUri(), { dbName }).asPromise();
      try {
        const models = createTenantModels(conn);
        await models.Project.create({
          key,
          name,
          description: '',
          createdByMemberId: new mongoose.Types.ObjectId(),
        });
      } finally {
        await conn.close();
      }
    };

    await seed(DB_A, 'ALPHA', 'Alpha project');
    await seed(DB_B, 'BETA', 'Beta project');
  }, 60_000);

  afterAll(async () => {
    await closeMasterDb();
    await mongod.stop();
  });

  it('never cross-reads across 50 interleaved concurrent calls for two tenants', async () => {
    const pool = createTenantPool({
      maxConnections: 2,
      idleTtlMs: 60_000,
      evictionIntervalMs: 0,
    });

    try {
      const calls = Array.from({ length: 50 }, (_, i) => {
        const dbName = i % 2 === 0 ? DB_A : DB_B;
        const expected = dbName === DB_A ? ['ALPHA'] : ['BETA'];
        return pool.withTenantDb(dbName, async (models) => {
          const projects = await models.Project.find({}).lean();
          await new Promise((resolve) => setTimeout(resolve, i % 5));
          return { dbName, keys: projects.map((p) => p.key), expected };
        });
      });

      const results = await Promise.all(calls);
      for (const result of results) {
        expect(result.keys).toEqual(result.expected);
      }

      const stats = pool.stats();
      expect(stats.size).toBe(2);
      expect(stats.maxConnections).toBe(2);
      expect(stats.totalInFlight).toBe(0);
    } finally {
      await pool.drainAll();
    }
  });

  it('dedupes concurrent cold opens for the same tenant into one connection', async () => {
    const pool = createTenantPool({
      maxConnections: 5,
      idleTtlMs: 60_000,
      evictionIntervalMs: 0,
    });

    try {
      const connections = new Set<Connection>();
      const counts = await Promise.all(
        Array.from({ length: 20 }, () =>
          pool.withTenantDb(DB_A, async (models, conn) => {
            connections.add(conn);
            return models.Project.countDocuments({});
          }),
        ),
      );

      expect(connections.size).toBe(1);
      expect(pool.stats().size).toBe(1);
      expect(counts.every((count) => count === 1)).toBe(true);
    } finally {
      await pool.drainAll();
    }
  });

  it('evicts the oldest idle entry at the connection cap and closes it', async () => {
    const pool = createTenantPool({
      maxConnections: 2,
      idleTtlMs: 60_000,
      evictionIntervalMs: 0,
    });

    try {
      let connA: Connection | null = null;
      await pool.withTenantDb(DB_A, async (_models, conn) => {
        connA = conn;
      });
      await pool.withTenantDb(DB_B, async () => undefined);
      expect(pool.stats().size).toBe(2);

      await pool.withTenantDb(DB_C, async () => undefined);

      const stats = pool.stats();
      expect(stats.size).toBe(2);
      expect(stats.entries.map((e) => e.dbName).sort()).toEqual([DB_B, DB_C].sort());
      expect(connA!.readyState).toBe(0);
    } finally {
      await pool.drainAll();
    }
  });

  it('keeps true LRU order when timestamps tie by refreshing recency on use', async () => {
    const nowSpy = vi.spyOn(Date, 'now').mockReturnValue(1_700_000_000_000);
    const pool = createTenantPool({
      maxConnections: 2,
      idleTtlMs: 60_000,
      evictionIntervalMs: 0,
    });

    try {
      let connA: Connection | null = null;
      let connB: Connection | null = null;
      await pool.withTenantDb(DB_A, async (_models, conn) => {
        connA = conn;
      });
      await pool.withTenantDb(DB_B, async (_models, conn) => {
        connB = conn;
      });
      // Re-use A so B becomes least-recently-used even with identical timestamps.
      await pool.withTenantDb(DB_A, async (_models, conn) => {
        expect(conn).toBe(connA);
      });

      await pool.withTenantDb(DB_C, async () => undefined);

      const stats = pool.stats();
      expect(stats.entries.map((e) => e.dbName).sort()).toEqual([DB_A, DB_C].sort());
      expect(connB!.readyState).toBe(0);
      expect(connA!.readyState).toBe(1);
    } finally {
      nowSpy.mockRestore();
      await pool.drainAll();
    }
  });

  it('evicts idle connections only after the TTL and never while in flight', async () => {
    const pool = createTenantPool({
      maxConnections: 3,
      idleTtlMs: 1_000,
      evictionIntervalMs: 0,
    });

    try {
      let conn: Connection | null = null;
      let evictedDuringFlight = -1;
      await pool.withTenantDb(DB_A, async (_models, c) => {
        conn = c;
        // Far past TTL, but this entry is leased right now so it must be protected.
        evictedDuringFlight = await pool.evictIdle(Date.now() + 60_000);
      });

      expect(evictedDuringFlight).toBe(0);
      expect(pool.stats().size).toBe(1);
      expect(conn!.readyState).toBe(1);

      const evictedAfterRelease = await pool.evictIdle(Date.now() + 60_000);
      expect(evictedAfterRelease).toBe(1);
      expect(pool.stats().size).toBe(0);
      expect(conn!.readyState).toBe(0);
    } finally {
      await pool.drainAll();
    }
  });

  it('serves a temporary connection when all pooled slots are busy and closes it after use', async () => {
    const pool = createTenantPool({
      maxConnections: 1,
      idleTtlMs: 60_000,
      evictionIntervalMs: 0,
    });

    try {
      let startedA: () => void = () => undefined;
      let releaseA: () => void = () => undefined;
      const aStarted = new Promise<void>((resolve) => {
        startedA = resolve;
      });
      const holdA = new Promise<void>((resolve) => {
        releaseA = resolve;
      });

      let connA: Connection | null = null;
      const callA = pool.withTenantDb(DB_A, async (_models, conn) => {
        connA = conn;
        startedA();
        await holdA;
      });

      await aStarted;
      expect(pool.stats().totalInFlight).toBe(1);

      let connTemp: Connection | null = null;
      const keys = await pool.withTenantDb(DB_B, async (models, conn) => {
        connTemp = conn;
        const projects = await models.Project.find({}).lean();
        return projects.map((p) => p.key);
      });

      expect(keys).toEqual(['BETA']);
      expect(connTemp).not.toBeNull();
      expect(connTemp).not.toBe(connA);
      // Temporary connection is closed immediately after the lease ends.
      expect(connTemp!.readyState).toBe(0);
      // Only the original pooled tenant entry remains.
      expect(pool.stats().size).toBe(1);
      expect(pool.stats().entries.map((e) => e.dbName)).toEqual([DB_A]);

      releaseA();
      await callA;
      expect(pool.stats().totalInFlight).toBe(0);
    } finally {
      await pool.drainAll();
    }
  });

  it('rejects unsafe db names and the Master database before opening a connection', async () => {
    const pool = createTenantPool({
      maxConnections: 2,
      idleTtlMs: 60_000,
      evictionIntervalMs: 0,
    });

    try {
      await expect(pool.withTenantDb('tenantos_bad-name', async () => undefined)).rejects.toThrow(
        /Invalid tenant dbName/,
      );
      await expect(pool.withTenantDb(MASTER_DB, async () => undefined)).rejects.toThrow(
        /Master database/,
      );
      await expect(pool.withTenantDb('not_a_tenant', async () => undefined)).rejects.toThrow(
        /Invalid tenant dbName/,
      );
      expect(pool.stats().size).toBe(0);
    } finally {
      await pool.drainAll();
    }
  });

  it('closes every pooled connection on drainAll and rejects new leases', async () => {
    const pool = createTenantPool({
      maxConnections: 5,
      idleTtlMs: 60_000,
      evictionIntervalMs: 0,
    });

    const connections: Connection[] = [];
    await pool.withTenantDb(DB_A, async (_models, conn) => {
      connections.push(conn);
    });
    await pool.withTenantDb(DB_B, async (_models, conn) => {
      connections.push(conn);
    });
    expect(pool.stats().size).toBe(2);

    await pool.drainAll();

    expect(pool.stats().size).toBe(0);
    for (const conn of connections) {
      expect(conn.readyState).toBe(0);
    }
    await expect(pool.withTenantDb(DB_A, async () => undefined)).rejects.toThrow(/draining/);
  });
});
