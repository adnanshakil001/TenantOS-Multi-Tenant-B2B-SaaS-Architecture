import { ERROR_CODES, type AuthRoleSummary } from '@tenantos/shared';
import type { NextFunction, Request, Response } from 'express';
import { tenantPool } from '../db/tenantPool.js';
import type { MemberDoc } from '../db/tenantModels.js';
import { AppError } from '../lib/errors.js';
import { writePlatformAudit } from '../lib/platformAudit.js';
import { verifyAccessToken } from '../lib/tokens.js';
import {
  expandPermissions,
  loadMemberRoles,
  toRoleSummaries,
} from '../modules/auth/memberPermissions.js';

export interface AuthContext {
  userId: string;
  memberId: string;
  member: MemberDoc;
  roles: AuthRoleSummary[];
  permissions: string[];
}

declare module 'express-serve-static-core' {
  interface Request {
    auth?: AuthContext;
  }
}

export async function authenticate(
  req: Request,
  _res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const header = req.headers.authorization;
    if (!header || !/^Bearer\s+\S+$/i.test(header)) {
      throw new AppError(401, ERROR_CODES.UNAUTHENTICATED, 'Authentication required.');
    }

    const token = header.replace(/^Bearer\s+/i, '').trim();
    const claims = verifyAccessToken(token);
    if (!claims) {
      throw new AppError(401, ERROR_CODES.UNAUTHENTICATED, 'Invalid or expired access token.');
    }

    const tenant = req.tenant;
    if (!tenant) {
      throw new AppError(401, ERROR_CODES.UNAUTHENTICATED, 'Authentication required.');
    }

    // T2 / AC10: a valid token minted for another tenant must never authenticate here.
    if (claims.tid !== String(tenant._id) || claims.tslug !== tenant.slug) {
      await writePlatformAudit({
        event: 'cross_tenant.access_attempt',
        severity: 'warning',
        tenantId: tenant._id,
        tenantSlug: tenant.slug,
        actorUserId: claims.sub,
        ip: req.ip,
        userAgent: req.get('user-agent'),
        meta: {
          tokenTenantId: claims.tid,
          tokenTenantSlug: claims.tslug,
          method: req.method,
          path: req.path,
        },
      });
      throw new AppError(
        403,
        ERROR_CODES.TENANT_MISMATCH,
        'This access token is not valid for this workspace.',
      );
    }

    const context = await tenantPool.withTenantDb(tenant.dbName, async (models) => {
      const member = await models.Member.findOne({ userId: claims.sub }).lean<MemberDoc>();
      if (!member) {
        throw new AppError(401, ERROR_CODES.UNAUTHENTICATED, 'Authentication required.');
      }
      if (member.status !== 'active') {
        throw new AppError(401, ERROR_CODES.SESSION_REVOKED, 'Session has been revoked. Please sign in again.');
      }
      if (member.tokenVersion !== claims.tv) {
        throw new AppError(401, ERROR_CODES.SESSION_REVOKED, 'Session has been revoked. Please sign in again.');
      }
      const roles = await loadMemberRoles(models, member.roleIds);
      return {
        member,
        roles: toRoleSummaries(roles),
        permissions: expandPermissions(roles),
      };
    });

    req.auth = {
      userId: String(context.member.userId),
      memberId: String(context.member._id),
      member: context.member,
      roles: context.roles,
      permissions: context.permissions,
    };
    next();
  } catch (err) {
    next(err);
  }
}
