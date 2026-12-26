import { createApp } from './app.js';
import { env } from './config/env.js';
import { logger } from './lib/logger.js';

const app = createApp(env);

const server = app.listen(env.PORT, () => {
  logger.info({ port: env.PORT, baseDomain: env.BASE_DOMAIN }, 'TenantOS API started');
});

function shutdown(signal: string): void {
  logger.info({ signal }, 'Shutting down TenantOS API');
  server.close(() => {
    process.exit(0);
  });
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
