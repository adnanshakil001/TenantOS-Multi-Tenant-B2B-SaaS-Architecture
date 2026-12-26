import { promises as dns } from 'node:dns';
import mongoose, { type Connection } from 'mongoose';
import { logger } from '../lib/logger.js';
import { createMasterModels, type MasterModels } from './masterModels.js';

mongoose.set('sanitizeFilter', true);

let masterConn: Connection | null = null;
let masterModels: MasterModels | null = null;
let masterUri: string | null = null;

async function ensureSrvDns(uri: string): Promise<void> {
  if (!uri.startsWith('mongodb+srv://')) return;
  const match = uri.match(/^mongodb\+srv:\/\/(?:[^@]+@)?([^/?#]+)/);
  const host = match?.[1];
  if (!host) return;

  try {
    await dns.resolveSrv(`_mongodb._tcp.${host}`);
  } catch (err) {
    const code = (err as NodeJS.ErrnoException).code;
    if (code === 'ECONNREFUSED' || code === 'ETIMEOUT' || code === 'EAI_AGAIN') {
      logger.warn({ code, host }, 'Local DNS failed SRV lookup; falling back to 8.8.8.8/1.1.1.1');
      dns.setServers(['8.8.8.8', '1.1.1.1']);
    }
  }
}

export async function connectMasterDb(uri: string, dbName: string): Promise<MasterModels> {
  if (masterConn && masterConn.readyState === 1 && masterModels) {
    return masterModels;
  }

  await ensureSrvDns(uri);

  const conn = await mongoose
    .createConnection(uri, {
      dbName,
      maxPoolSize: 10,
      serverSelectionTimeoutMS: 5000,
    })
    .asPromise();

  masterConn = conn;
  masterUri = uri;
  masterModels = createMasterModels(conn);
  return masterModels;
}

export function getMasterUri(): string {
  if (!masterUri) {
    throw new Error('Master database URI is not initialized');
  }
  return masterUri;
}

export function getMasterConnection(): Connection | null {
  return masterConn;
}

export function getMasterModels(): MasterModels {
  if (!masterModels) {
    throw new Error('Master database is not connected');
  }
  return masterModels;
}

export async function pingMasterDb(): Promise<boolean> {
  if (!masterConn || masterConn.readyState !== 1 || !masterConn.db) {
    return false;
  }
  try {
    await masterConn.db.admin().ping();
    return true;
  } catch {
    return false;
  }
}

export async function closeMasterDb(): Promise<void> {
  if (masterConn) {
    await masterConn.close();
    masterConn = null;
    masterUri = null;
    masterModels = null;
  }
}
