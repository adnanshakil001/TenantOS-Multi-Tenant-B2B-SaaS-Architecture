import {
  DEFAULT_BRANDING_COLORS,
  ERROR_CODES,
  SYSTEM_ROLES,
  TENANT_DB_NAME_REGEX,
  tenantDbName,
  validateTenantSlug,
  type ProvisionTenantInput,
  type ProvisionTenantResponse,
} from '@tenantos/shared';
import mongoose, { type Connection, type Types } from 'mongoose';
import { getMasterModels, getMasterUri } from '../../db/master.js';
import type { UserDoc } from '../../db/masterModels.js';
import { createTenantModels } from '../../db/tenantModels.js';
import { AppError } from '../../lib/errors.js';
import { logger } from '../../lib/logger.js';
import { hashPassword, verifyPassword } from '../../lib/password.js';
import { writePlatformAudit } from '../../lib/platformAudit.js';
import { invalidateTenantCache } from '../../middleware/tenantContext.js';

export interface ProvisionHooks {
  /** Test-only hook to simulate a failure mid-provisioning and verify compensating rollback. */
  afterRolesSeeded?: () => Promise<void> | void;
}

const STALE_PROVISIONING_MS = 10 * 60_000;

/** Returns the first indexed field of a Mongo duplicate-key (E11000) error, or null. */
function duplicateKeyField(err: unknown): string | null {
  if (!err || typeof err !== 'object' || (err as { code?: unknown }).code !== 11000) return null;
  const pattern = (err as { keyPattern?: Record<string, unknown> }).keyPattern;
  if (!pattern || typeof pattern !== 'object') return null;
  return Object.keys(pattern)[0] ?? null;
}

const EMAIL_IN_USE_MESSAGE =
  'That email already has an account. Enter its existing password to create another workspace.';

export async function provisionTenant(
  input: ProvisionTenantInput,
  baseDomain: string,
  hooks?: ProvisionHooks,
): Promise<ProvisionTenantResponse> {
  const slugCheck = validateTenantSlug(input.slug);
  if (!slugCheck.valid) {
    if (slugCheck.reason === 'reserved') {
      throw new AppError(409, ERROR_CODES.SLUG_RESERVED, 'That workspace URL is reserved.');
    }
    throw new AppError(
      422,
      ERROR_CODES.SLUG_INVALID,
      'Slug must be 3–30 lowercase letters, numbers, or single hyphens.',
    );
  }

  const slug = slugCheck.slug;
  const dbName = tenantDbName(slug);
  const { Tenant, User } = getMasterModels();

  const existing = await Tenant.exists({ slug });
  if (existing) {
    throw new AppError(409, ERROR_CODES.SLUG_TAKEN, 'That workspace URL is already taken.');
  }

  // A global User identity is reused across workspaces, but only after proving ownership
  // with the existing password. Never silently attach an existing user (or drop the password).
  const existingUser: UserDoc | null = await User.findOne({ email: input.ownerEmail }).exec();
  if (existingUser) {
    const passwordMatches = await verifyPassword(input.ownerPassword, existingUser.passwordHash);
    if (!passwordMatches) {
      throw new AppError(409, ERROR_CODES.EMAIL_IN_USE, EMAIL_IN_USE_MESSAGE);
    }
  }

  let tenantDoc;
  try {
    tenantDoc = await Tenant.create({
      slug,
      name: input.name,
      dbName,
      billingEmail: input.ownerEmail,
      status: 'provisioning',
      branding: {
        primaryColor: input.primaryColor ?? DEFAULT_BRANDING_COLORS.primaryColor,
        secondaryColor: input.secondaryColor ?? DEFAULT_BRANDING_COLORS.secondaryColor,
        accentColor: input.accentColor ?? DEFAULT_BRANDING_COLORS.accentColor,
        logoUrl: '',
        tagline: input.tagline ?? '',
        borderRadius: 10,
      },
    });
  } catch (err) {
    if (duplicateKeyField(err) === 'slug') {
      throw new AppError(409, ERROR_CODES.SLUG_TAKEN, 'That workspace URL is already taken.');
    }
    throw err;
  }

  let tenantConn: Connection | null = null;

  try {
    tenantConn = await mongoose
      .createConnection(getMasterUri(), {
        dbName,
        maxPoolSize: 5,
        serverSelectionTimeoutMS: 5000,
      })
      .asPromise();

    const tenantModels = createTenantModels(tenantConn);
    // Wait for background autoIndex creation so a later rollback dropDatabase() cannot race
    // with pending index builds that would recreate collections after the drop.
    await Promise.all(Object.values(tenantModels).map((model) => model.init()));

    // Seed immutable system roles (Admin, Manager, Viewer)
    const seededRoles = await tenantModels.Role.insertMany(
      SYSTEM_ROLES.map((role) => ({
        key: role.key,
        name: role.name,
        description: role.description,
        permissions: [...role.permissions],
        isSystem: role.isSystem,
      })),
    );

    if (hooks?.afterRolesSeeded) {
      await hooks.afterRolesSeeded();
    }

    const adminRole = seededRoles.find((r) => r.key === 'admin');
    if (!adminRole) {
      throw new Error('Failed to seed admin system role');
    }

    // Find or create global User identity (same email can join multiple workspaces)
    let user = existingUser;
    if (!user) {
      const passwordHash = await hashPassword(input.ownerPassword);
      user = await User.create({
        email: input.ownerEmail,
        name: input.ownerName,
        passwordHash,
      });
    }

    await tenantModels.Member.create({
      userId: user._id,
      email: user.email,
      name: input.ownerName,
      roleIds: [adminRole._id],
      status: 'active',
      tokenVersion: 1,
    });

    tenantDoc.status = 'active';
    await tenantDoc.save();
    invalidateTenantCache(slug);

    await writePlatformAudit({
      event: 'tenant.provisioned',
      severity: 'info',
      tenantId: tenantDoc._id,
      tenantSlug: slug,
      actorUserId: user._id,
      meta: { slug, plan: tenantDoc.plan },
    });

    logger.info({ slug, dbName }, 'Provisioned new tenant workspace');

    const portSuffix = baseDomain === 'lvh.me' ? ':5173' : '';
    const protocol = baseDomain === 'lvh.me' ? 'http' : 'https';
    return {
      slug,
      name: tenantDoc.name,
      url: `${protocol}://${slug}.${baseDomain}${portSuffix}`,
    };
  } catch (err) {
    logger.error({ err, slug, dbName }, 'Provisioning failed; running compensating rollback');

    if (tenantConn) {
      try {
        await tenantConn.dropDatabase();
      } catch (dropErr) {
        logger.error({ err: dropErr, dbName }, 'Failed to drop tenant DB during rollback');
      }
      try {
        await tenantConn.close();
      } catch {
        // best-effort close
      }
    }

    try {
      await Tenant.deleteOne({ _id: tenantDoc._id });
    } catch (delErr) {
      logger.error({ err: delErr, slug }, 'Failed to delete Master tenant record during rollback');
    }

    // Race-safe mapping for concurrent requests: unique index violations become 409s.
    const dupField = duplicateKeyField(err);
    if (dupField === 'email') {
      throw new AppError(409, ERROR_CODES.EMAIL_IN_USE, EMAIL_IN_USE_MESSAGE);
    }
    if (dupField === 'slug') {
      throw new AppError(409, ERROR_CODES.SLUG_TAKEN, 'That workspace URL is already taken.');
    }
    throw err;
  } finally {
    if (tenantConn && tenantConn.readyState === 1) {
      await tenantConn.close().catch(() => undefined);
    }
  }
}

/**
 * Compensating cleanup for a hard crash (SIGKILL/power loss) during provisioning:
 * rollback only runs on caught errors, so tenants stuck in `provisioning` older than
 * the cutoff are dropped (tenant DB + Master record). Returns the number cleaned.
 * ONLY databases matching the safe `tenantos_<slug>` pattern are ever dropped.
 */
export async function cleanupStaleProvisioning(
  maxAgeMs: number = STALE_PROVISIONING_MS,
): Promise<number> {
  const { Tenant } = getMasterModels();
  const cutoff = new Date(Date.now() - maxAgeMs);
  // Global `sanitizeFilter` breaks `$lt` date ranges on Mongoose queries, so filter the
  // (normally tiny) set of stuck tenants in JS instead.
  const provisioning = await Tenant.find({ status: 'provisioning' }).exec();
  const stale = provisioning.filter(
    (t) => t.createdAt instanceof Date && t.createdAt.getTime() < cutoff.getTime(),
  );

  let cleaned = 0;
  for (const tenant of stale) {
    const dbName: string = tenant.dbName;
    if (!TENANT_DB_NAME_REGEX.test(dbName)) {
      logger.error({ slug: tenant.slug, dbName }, 'Refusing to clean tenant with unsafe dbName');
      continue;
    }

    let conn: Connection | null = null;
    try {
      conn = await mongoose
        .createConnection(getMasterUri(), {
          dbName,
          maxPoolSize: 2,
          serverSelectionTimeoutMS: 5000,
        })
        .asPromise();
      await conn.dropDatabase();
      await Tenant.deleteOne({ _id: tenant._id as Types.ObjectId });
      invalidateTenantCache(tenant.slug);
      cleaned += 1;
      logger.warn({ slug: tenant.slug, dbName }, 'Cleaned up stale provisioning tenant');
    } catch (err) {
      logger.error({ err, slug: tenant.slug, dbName }, 'Failed to clean up stale provisioning tenant');
    } finally {
      if (conn) await conn.close().catch(() => undefined);
    }
  }
  return cleaned;
}
