import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { pinoHttp } from 'pino-http';
import { env, type AppEnv } from './config/env.js';
import { tenantPool } from './db/tenantPool.js';
import { logger } from './lib/logger.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { requestIdMiddleware } from './middleware/requestId.js';
import { createTenantContext } from './middleware/tenantContext.js';
import { auditLogRouter } from './modules/audit/audit.routes.js';
import { authRouter } from './modules/auth/auth.routes.js';
import { featureFlagRouter } from './modules/feature-flags/featureFlag.routes.js';
import { healthRouter } from './modules/health/health.routes.js';
import { inviteRouter } from './modules/invites/invite.routes.js';
import { memberRouter } from './modules/members/member.routes.js';
import { projectRouter } from './modules/projects/project.routes.js';
import { permissionRouter, roleRouter } from './modules/roles/role.routes.js';
import { publicRouter } from './modules/public/public.routes.js';
import { projectTaskRouter, taskRouter } from './modules/tasks/task.routes.js';

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function createApp(config: AppEnv = env): express.Express {
  const app = express();
  app.disable('x-powered-by');
  if (config.TRUST_PROXY) {
    // Trust exactly one reverse-proxy hop (Caddy/Cloudflare) so req.ip is the client.
    app.set('trust proxy', 1);
  }
  tenantPool.configure({
    maxConnections: config.MAX_TENANT_CONNECTIONS,
    idleTtlMs: config.TENANT_IDLE_TTL_MS,
  });

  const allowedOriginRegex = new RegExp(
    `^https?://([a-z0-9-]+\\.)?${escapeRegex(config.BASE_DOMAIN)}(:\\d+)?$`,
    'i',
  );

  app.use(requestIdMiddleware);
  app.use(
    pinoHttp({
      logger,
      genReqId: (req) => req.requestId ?? 'unknown',
    }),
  );
  app.use(helmet());
  app.use(
    cors({
      origin(origin, callback) {
        if (!origin || allowedOriginRegex.test(origin)) {
          callback(null, true);
          return;
        }
        callback(null, false);
      },
      credentials: true,
    }),
  );
  app.use(express.json({ limit: '100kb' }));
  app.use(cookieParser());

  // Health & readiness bypass tenant resolution
  app.use('/api/v1', healthRouter);

  // All other routes resolve tenant strictly from Host header
  const tenantContext = createTenantContext(config.BASE_DOMAIN);
  app.use('/api/v1/public', tenantContext, publicRouter);
  app.use('/api/v1/auth', tenantContext, authRouter);
  app.use('/api/v1/permissions', tenantContext, permissionRouter);
  app.use('/api/v1/roles', tenantContext, roleRouter);
  app.use('/api/v1/members', tenantContext, memberRouter);
  app.use('/api/v1/invites', tenantContext, inviteRouter);
  app.use('/api/v1/feature-flags', tenantContext, featureFlagRouter);
  app.use('/api/v1/audit-logs', tenantContext, auditLogRouter);
  app.use('/api/v1/projects/:id/tasks', tenantContext, projectTaskRouter);
  app.use('/api/v1/projects', tenantContext, projectRouter);
  app.use('/api/v1/tasks', tenantContext, taskRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
