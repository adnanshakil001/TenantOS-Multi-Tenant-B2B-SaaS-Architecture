import { TENANT_DB_NAME_REGEX } from '@tenantos/shared';
import mongoose, { type Connection } from 'mongoose';
import { env } from '../config/env.js';
import { logger } from '../lib/logger.js';
import { getMasterConnection, getMasterUri } from './master.js';
import { createTenantModels, type TenantModels } from './tenantModels.js';

export interface PoolEntry {
  dbName: string;
  conn: Connection;
  models: TenantModels;
  lastUsedAt: number;
  /** Monotonic recency sequence so LRU stays deterministic even when Date.now() ties. */
  lastUsedSeq: number;
  inFlight: number;
  closing: boolean;
}

export interface TenantPoolStats {
  size: number;
  maxConnections: number;
  idleTtlMs: number;
  totalInFlight: number;
  entries: Array<{
    dbName: string;
    inFlight: number;
    idleMs: number;
    closing: boolean;
  }>;
}

export interface TenantPoolOptions {
  maxConnections?: number;
  idleTtlMs?: number;
  /** Background eviction sweep cadence; 0 disables the timer (tests call evictIdle directly). */
  evictionIntervalMs?: number;
}

export interface TenantPool {
  withTenantDb<T>(
    dbName: string,
    fn: (models: TenantModels, conn: Connection) => Promise<T>,
  ): Promise<T>;
  evictIdle(now?: number): Promise<number>;
  drainAll(): Promise<void>;
  stats(now?: number): TenantPoolStats;
  configure(options: { maxConnections?: number; idleTtlMs?: number }): void;
}

interface Lease {
  entry: PoolEntry;
  temporary: boolean;
}

interface OpenResult {
  entry: PoolEntry | null;
  stored: boolean;
}

/**
 * Programmer-error guard: the pool NEVER accepts a dbName that is not a derived tenant DB
 * (never client input). tenantDbName(slug) produces 'tenantos_<slug with - as _>'.
 */
function assertSafeDbName(dbName: string): void {
  if (!TENANT_DB_NAME_REGEX.test(dbName)) {
    throw new Error(`Invalid tenant dbName for connection pool: ${dbName}`);
  }
  const masterDbName = getMasterConnection()?.name ?? env.MASTER_DB_NAME;
  if (dbName === env.MASTER_DB_NAME || dbName === masterDbName) {
    throw new Error('Refusing to open the Master database through the tenant pool');
  }
}

export function createTenantPool(options: TenantPoolOptions = {}): TenantPool {
  let maxConnections = Math.max(1, options.maxConnections ?? env.MAX_TENANT_CONNECTIONS);
  let idleTtlMs = Math.max(0, options.idleTtlMs ?? env.TENANT_IDLE_TTL_MS);
  const evictionIntervalMs = options.evictionIntervalMs ?? 60_000;

  const entries = new Map<string, PoolEntry>();
  // Dedupes concurrent cold opens for the same dbName (50 parallel first requests = 1 connection).
  const pendingOpens = new Map<string, Promise<OpenResult>>();
  // Slots promised to in-progress stored opens so concurrent cold opens cannot exceed the cap.
  let reservedSlots = 0;
  let useSeq = 0;
  let draining = false;

  function touch(entry: PoolEntry): void {
    entry.lastUsedAt = Date.now();
    entry.lastUsedSeq = ++useSeq;
  }

  async function openEntry(dbName: string): Promise<PoolEntry> {
    const conn = await mongoose
      .createConnection(getMasterUri(), {
        dbName,
        maxPoolSize: 5,
        minPoolSize: 0,
        serverSelectionTimeoutMS: 5000,
      })
      .asPromise();

    try {
      return {
        dbName,
        conn,
        models: createTenantModels(conn),
        lastUsedAt: Date.now(),
        lastUsedSeq: 0,
        inFlight: 0,
        closing: false,
      };
    } catch (err) {
      // Never leak an open socket if schema compilation fails.
      await conn.close().catch(() => undefined);
      throw err;
    }
  }

  async function closeEntry(entry: PoolEntry): Promise<void> {
    if (entry.closing) return;
    entry.closing = true;
    try {
      await entry.conn.close();
    } catch (err) {
      logger.warn({ err, dbName: entry.dbName }, 'Failed to close tenant pool connection');
    }
  }

  function findOldestIdle(): PoolEntry | null {
    let oldest: PoolEntry | null = null;
    for (const entry of entries.values()) {
      if (entry.closing || entry.inFlight > 0) continue;
      if (!oldest || entry.lastUsedSeq < oldest.lastUsedSeq) oldest = entry;
    }
    return oldest;
  }

  async function openStored(dbName: string): Promise<OpenResult> {
    while (entries.size + reservedSlots >= maxConnections) {
      if (draining) return { entry: null, stored: false };
      const victim = findOldestIdle();
      if (!victim) {
        // Pool is full and every entry is in flight: caller gets a temporary connection.
        return { entry: null, stored: false };
      }
      entries.delete(victim.dbName);
      await closeEntry(victim);
    }

    if (draining) return { entry: null, stored: false };

    reservedSlots += 1;
    try {
      const entry = await openEntry(dbName);
      if (draining) {
        await closeEntry(entry);
        return { entry: null, stored: false };
      }
      // Reserve the slot for the initiating caller so cap eviction can never pick
      // this brand-new idle entry before its lease begins.
      entry.inFlight = 1;
      touch(entry);
      entries.set(dbName, entry);
      return { entry, stored: true };
    } finally {
      reservedSlots -= 1;
    }
  }

  async function acquire(dbName: string): Promise<Lease> {
    assertSafeDbName(dbName);
    if (draining) throw new Error('Tenant pool is draining');

    for (;;) {
      const existing = entries.get(dbName);
      if (existing && !existing.closing && existing.conn.readyState === 1) {
        existing.inFlight += 1;
        touch(existing);
        return { entry: existing, temporary: false };
      }
      if (existing) {
        // Connection dropped or was marked closing: replace it.
        entries.delete(dbName);
        void closeEntry(existing);
      }

      let pending = pendingOpens.get(dbName);
      let initiator = false;
      if (!pending) {
        initiator = true;
        pending = openStored(dbName);
        pendingOpens.set(dbName, pending);
        void pending
          .finally(() => {
            if (pendingOpens.get(dbName) === pending) pendingOpens.delete(dbName);
          })
          .catch(() => undefined);
      }

      const result = await pending;
      if (draining) throw new Error('Tenant pool is draining');

      if (result.stored && result.entry) {
        if (!initiator) {
          result.entry.inFlight += 1;
          touch(result.entry);
        }
        return { entry: result.entry, temporary: false };
      }

      // Never block or reject requests when all pooled slots are busy.
      const temp = await openEntry(dbName);
      if (draining) {
        await closeEntry(temp);
        throw new Error('Tenant pool is draining');
      }
      temp.inFlight = 1;
      return { entry: temp, temporary: true };
    }
  }

  async function evictIdle(now: number = Date.now()): Promise<number> {
    const victims: PoolEntry[] = [];
    for (const [dbName, entry] of entries) {
      if (entry.inFlight === 0 && !entry.closing && now - entry.lastUsedAt > idleTtlMs) {
        entries.delete(dbName);
        victims.push(entry);
      }
    }
    await Promise.all(victims.map((v) => closeEntry(v)));
    return victims.length;
  }

  let timer: ReturnType<typeof setInterval> | null = null;
  if (evictionIntervalMs > 0) {
    timer = setInterval(() => {
      void evictIdle().catch((err) => {
        logger.warn({ err }, 'Tenant pool idle eviction sweep failed');
      });
    }, evictionIntervalMs);
    timer.unref?.();
  }

  return {
    async withTenantDb<T>(
      dbName: string,
      fn: (models: TenantModels, conn: Connection) => Promise<T>,
    ): Promise<T> {
      const lease = await acquire(dbName);
      try {
        return await fn(lease.entry.models, lease.entry.conn);
      } finally {
        lease.entry.inFlight = Math.max(0, lease.entry.inFlight - 1);
        touch(lease.entry);
        if (lease.temporary) {
          await closeEntry(lease.entry);
        }
      }
    },

    evictIdle,

    async drainAll(): Promise<void> {
      draining = true;
      if (timer) {
        clearInterval(timer);
        timer = null;
      }
      await Promise.allSettled([...pendingOpens.values()]);
      const all = [...entries.values()];
      entries.clear();
      await Promise.all(all.map((e) => closeEntry(e)));
    },

    stats(now: number = Date.now()): TenantPoolStats {
      const list = [...entries.values()];
      return {
        size: list.length,
        maxConnections,
        idleTtlMs,
        totalInFlight: list.reduce((sum, e) => sum + e.inFlight, 0),
        entries: list.map((e) => ({
          dbName: e.dbName,
          inFlight: e.inFlight,
          idleMs: Math.max(0, now - e.lastUsedAt),
          closing: e.closing,
        })),
      };
    },

    configure(next: { maxConnections?: number; idleTtlMs?: number }): void {
      if (next.maxConnections !== undefined) {
        maxConnections = Math.max(1, Math.floor(next.maxConnections));
      }
      if (next.idleTtlMs !== undefined) {
        idleTtlMs = Math.max(0, Math.floor(next.idleTtlMs));
      }
    },
  };
}

/** Process-wide pool used by API routes (limits applied from env; createApp re-applies config). */
export const tenantPool: TenantPool = createTenantPool();
