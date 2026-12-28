import { createApp } from './app.js';
import { env } from './config/env.js';
import { closeMasterDb, connectMasterDb } from './db/master.js';
import { tenantPool } from './db/tenantPool.js';
import { logger } from './lib/logger.js';
import { cleanupStaleProvisioning } from './modules/tenants/provisioning.service.js';

async function bootstrap(): Promise<void> {
  if (env.MONGODB_URI) {
    await connectMasterDb(env.MONGODB_URI, env.MASTER_DB_NAME);
    logger.info({ masterDb: env.MASTER_DB_NAME }, 'Connected to Master MongoDB');
    try {
      const cleaned = await cleanupStaleProvisioning();
      if (cleaned > 0) logger.warn({ cleaned }, 'Removed stale provisioning tenants');
    } catch (err) {
      logger.warn({ err }, 'Stale provisioning cleanup failed; continuing startup');
    }
  } else {
    logger.warn('MONGODB_URI is not set; starting API without Master DB connection');
  }

  const app = createApp(env);
  const server = app.listen(env.PORT, () => {
    logger.info({ port: env.PORT, baseDomain: env.BASE_DOMAIN }, 'TenantOS API started');
  });

  const shutdown = (signal: string): void => {
    logger.info({ signal }, 'Shutting down TenantOS API');
    server.close(async () => {
      await tenantPool.drainAll();
      await closeMasterDb();
      process.exit(0);
    });
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

bootstrap().catch((err) => {
  logger.error({ err }, 'Failed to start TenantOS API');
  process.exit(1);
});
