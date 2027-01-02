import {
  ERROR_CODES,
  acceptInviteSchema,
  loginSchema,
  type AcceptInviteInput,
  type AuthMeResponse,
  type LoginInput,
  type LoginResponse,
  type RefreshResponse,
} from '@tenantos/shared';
import { Router, type Request } from 'express';
import rateLimit from 'express-rate-limit';
import { env } from '../../config/env.js';
import { clearRefreshCookie, REFRESH_COOKIE_NAME, setRefreshCookie } from '../../lib/cookies.js';
import { AppError } from '../../lib/errors.js';
import { authenticate } from '../../middleware/authenticate.js';
import { requireTenant } from '../../middleware/tenantContext.js';
import { validateBody } from '../../middleware/validate.js';
import { acceptInvite } from '../invites/invite.service.js';
import { loginTenantUser, logoutTenantSession, rotateRefreshToken } from './auth.service.js';

function requestMeta(req: Request): { ip?: string; userAgent?: string } {
  return { ip: req.ip, userAgent: req.get('user-agent') };
}

function readRefreshCookie(req: Request): string | null {
  const cookies = req.cookies as Record<string, unknown> | undefined;
  const raw = cookies?.[REFRESH_COOKIE_NAME];
  return typeof raw === 'string' && raw.length > 0 ? raw : null;
}

export interface LoginRateLimiterOptions {
  skip?: () => boolean;
  max?: number;
}

export function createLoginRateLimiter(options: LoginRateLimiterOptions = {}) {
  return rateLimit({
    windowMs: 60_000,
    max: options.max ?? 10,
    standardHeaders: true,
    legacyHeaders: false,
    skip: options.skip ?? (() => env.NODE_ENV === 'test'),
    handler: (_req, _res, next) => {
      next(
        new AppError(
          429,
          ERROR_CODES.RATE_LIMITED,
          'Too many login attempts. Please try again later.',
        ),
      );
    },
  });
}

export const authRouter = Router();

const loginRateLimiter = createLoginRateLimiter();

// Auth is always tenant-scoped: root host requests resolve to 404 TENANT_NOT_FOUND.
authRouter.use(requireTenant);

authRouter.post(
  '/login',
  loginRateLimiter,
  validateBody(loginSchema),
  async (req, res, next) => {
    try {
      const result = await loginTenantUser(req.body as LoginInput, req.tenant!, requestMeta(req));
      setRefreshCookie(
        res,
        result.refreshToken,
        env.NODE_ENV,
        Math.max(0, result.refreshExpiresAt.getTime() - Date.now()),
      );
      const data: LoginResponse = {
        accessToken: result.accessToken,
        user: result.user,
        tenant: result.tenant,
        permissions: result.permissions,
      };
      res.status(200).json({ data });
    } catch (err) {
      next(err);
    }
  },
);

authRouter.post(
  '/accept-invite',
  validateBody(acceptInviteSchema),
  async (req, res, next) => {
    try {
      const data = await acceptInvite(req.tenant!, req.body as AcceptInviteInput);
      res.status(200).json({ data });
    } catch (err) {
      next(err);
    }
  },
);

authRouter.post('/refresh', async (req, res, next) => {
  try {
    const rawToken = readRefreshCookie(req);
    if (!rawToken) {
      throw new AppError(401, ERROR_CODES.UNAUTHENTICATED, 'Refresh token is required.');
    }
    const result = await rotateRefreshToken(rawToken, req.tenant!, requestMeta(req));
    setRefreshCookie(
      res,
      result.refreshToken,
      env.NODE_ENV,
      Math.max(0, result.refreshExpiresAt.getTime() - Date.now()),
    );
    const data: RefreshResponse = { accessToken: result.accessToken };
    res.status(200).json({ data });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/logout', async (req, res, next) => {
  try {
    const rawToken = readRefreshCookie(req);
    if (rawToken) {
      await logoutTenantSession(rawToken, req.tenant!);
    }
    clearRefreshCookie(res, env.NODE_ENV);
    res.status(204).send();
  } catch (err) {
    next(err);
  }
});

authRouter.get('/me', authenticate, (req, res) => {
  const auth = req.auth!;
  const tenant = req.tenant!;
  const data: AuthMeResponse = {
    user: { id: auth.userId, email: auth.member.email, name: auth.member.name },
    tenant: { slug: tenant.slug, name: tenant.name },
    member: { id: auth.memberId, status: auth.member.status },
    roles: auth.roles,
    permissions: auth.permissions,
    featureFlags: {
      tasks: tenant.featureFlags.tasks,
      auditLog: tenant.featureFlags.auditLog,
      customBranding: tenant.featureFlags.customBranding,
    },
  };
  res.status(200).json({ data });
});
