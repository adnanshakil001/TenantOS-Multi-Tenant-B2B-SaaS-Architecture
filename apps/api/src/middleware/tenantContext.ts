import { ERROR_CODES } from '@tenantos/shared';
import type { NextFunction, Request, Response } from 'express';
import { getMasterModels } from '../db/master.js';
import type { TenantDoc } from '../db/masterModels.js';
import { AppError } from '../lib/errors.js';
import { parseTenantHost } from '../lib/host.js';

declare module 'express-serve-static-core' {
  interface Request {
    hostKind?: 'root' | 'tenant';
    tenant?: TenantDoc;
  }
}

interface CacheEntry {
  tenant: TenantDoc;
  expiresAt: number;
}

const TENANT_CACHE_TTL_MS = 60_000;
const tenantCache = new Map<string, CacheEntry>();

export function invalidateTenantCache(slug?: string): void {
  if (slug) {
    tenantCache.delete(slug.toLowerCase());
    return;
  }
  tenantCache.clear();
}

export function createTenantContext(baseDomain: string) {
  return async function tenantContext(
    req: Request,
    _res: Response,
    next: NextFunction,
  ): Promise<void> {
    try {
      // Tenant identity is derived strictly from the Host header (never body/query/X-Tenant-Slug)
      const parsed = parseTenantHost(req.headers.host, baseDomain);

      if (parsed.kind === 'invalid') {
        throw new AppError(404, ERROR_CODES.TENANT_NOT_FOUND, 'Workspace not found.');
      }

      if (parsed.kind === 'root') {
        req.hostKind = 'root';
        next();
        return;
      }

      req.hostKind = 'tenant';

      const now = Date.now();
      const cached = tenantCache.get(parsed.slug);
      let tenant: TenantDoc | null = null;

      if (cached && cached.expiresAt > now) {
        tenant = cached.tenant;
      } else {
        const { Tenant } = getMasterModels();
        tenant = await Tenant.findOne({ slug: parsed.slug }).lean<TenantDoc>().exec();
        if (tenant) {
          tenantCache.set(parsed.slug, { tenant, expiresAt: now + TENANT_CACHE_TTL_MS });
        }
      }

      if (!tenant) {
        throw new AppError(404, ERROR_CODES.TENANT_NOT_FOUND, 'Workspace not found.');
      }

      if (tenant.status === 'suspended') {
        throw new AppError(403, ERROR_CODES.TENANT_SUSPENDED, 'This workspace is suspended.');
      }

      req.tenant = tenant;
      next();
    } catch (err) {
      next(err);
    }
  };
}

export function requireRoot(req: Request, _res: Response, next: NextFunction): void {
  if (req.hostKind !== 'root') {
    next(new AppError(404, ERROR_CODES.NOT_FOUND, 'Endpoint available on root domain only.'));
    return;
  }
  next();
}

export function requireTenant(req: Request, _res: Response, next: NextFunction): void {
  if (req.hostKind !== 'tenant' || !req.tenant) {
    next(new AppError(404, ERROR_CODES.TENANT_NOT_FOUND, 'Workspace not found.'));
    return;
  }
  next();
}
