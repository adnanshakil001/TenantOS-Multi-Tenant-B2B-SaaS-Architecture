import {
  ERROR_CODES,
  SYSTEM_ROLES,
  tenantDbName,
  validateTenantSlug,
  type ProvisionTenantInput,
  type ProvisionTenantResponse,
} from '@tenantos/shared';
import mongoose, { type Connection } from 'mongoose';
import { getMasterModels, getMasterUri } from '../../db/master.js';
import { createTenantModels } from '../../db/tenantModels.js';
import { AppError } from '../../lib/errors.js';
import { logger } from '../../lib/logger.js';
import { hashPassword } from '../../lib/password.js';
import { invalidateTenantCache } from '../../middleware/tenantContext.js';

export interface ProvisionHooks {
  /** Test-only hook to simulate a failure mid-provisioning and verify compensating rollback. */
  afterRolesSeeded?: () => Promise<void> | void;
}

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

  const tenantDoc = await Tenant.create({
    slug,
    name: input.name,
    dbName,
    billingEmail: input.ownerEmail,
    status: 'provisioning',
    branding: {
      primaryColor: input.primaryColor ?? '#2D4ED8',
      secondaryColor: input.secondaryColor ?? '#1B2430',
      accentColor: input.accentColor ?? '#0E8F7E',
      logoUrl: '',
      tagline: input.tagline ?? '',
      borderRadius: 10,
    },
  });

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
    let user = await User.findOne({ email: input.ownerEmail }).exec();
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

    throw err;
  } finally {
    if (tenantConn && tenantConn.readyState === 1) {
      await tenantConn.close().catch(() => undefined);
    }
  }
}
