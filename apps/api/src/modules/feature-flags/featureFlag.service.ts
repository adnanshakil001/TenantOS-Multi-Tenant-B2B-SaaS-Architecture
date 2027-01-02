import {
  DEFAULT_FEATURE_FLAGS,
  ERROR_CODES,
  FEATURE_FLAG_DEFINITIONS,
  FEATURE_FLAG_KEYS,
  type FeatureFlagsDto,
  type UpdateFeatureFlagsInput,
} from '@tenantos/shared';
import { getMasterModels } from '../../db/master.js';
import type { TenantDoc, TenantFeatureFlags } from '../../db/masterModels.js';
import { tenantPool } from '../../db/tenantPool.js';
import { AppError } from '../../lib/errors.js';
import { writeTenantAudit, type TenantActor } from '../../lib/tenantAudit.js';
import { invalidateTenantCache } from '../../middleware/tenantContext.js';

export function toFeatureFlagsDto(flags: TenantFeatureFlags): FeatureFlagsDto {
  const result = {} as FeatureFlagsDto;
  for (const definition of FEATURE_FLAG_DEFINITIONS) {
    result[definition.key] = {
      key: definition.key,
      label: definition.label,
      description: definition.description,
      enabled: Boolean(flags[definition.key]),
    };
  }
  return result;
}

export function getFeatureFlags(tenant: TenantDoc): FeatureFlagsDto {
  const flags = tenant.featureFlags ?? DEFAULT_FEATURE_FLAGS;
  return toFeatureFlagsDto({
    tasks: flags.tasks,
    auditLog: flags.auditLog,
    customBranding: flags.customBranding,
  });
}

export async function updateFeatureFlags(
  tenant: TenantDoc,
  input: UpdateFeatureFlagsInput,
  actor: TenantActor,
): Promise<FeatureFlagsDto> {
  const { Tenant } = getMasterModels();
  const current = await Tenant.findById(tenant._id).lean<TenantDoc>();
  if (!current) {
    throw new AppError(404, ERROR_CODES.TENANT_NOT_FOUND, 'Workspace not found.');
  }

  const currentFlags: TenantFeatureFlags = current.featureFlags ?? {
    tasks: DEFAULT_FEATURE_FLAGS.tasks,
    auditLog: DEFAULT_FEATURE_FLAGS.auditLog,
    customBranding: DEFAULT_FEATURE_FLAGS.customBranding,
  };
  const nextFlags: TenantFeatureFlags = {
    tasks: input.tasks ?? currentFlags.tasks,
    auditLog: input.auditLog ?? currentFlags.auditLog,
    customBranding: input.customBranding ?? currentFlags.customBranding,
  };
  const changedKeys = FEATURE_FLAG_KEYS.filter((key) => currentFlags[key] !== nextFlags[key]);

  await Tenant.updateOne({ _id: current._id }, { $set: { featureFlags: nextFlags } });
  invalidateTenantCache(tenant.slug);

  if (changedKeys.length > 0) {
    const summary = changedKeys.map((key) => `${key}=${nextFlags[key]}`).join(', ');
    await tenantPool.withTenantDb(tenant.dbName, async (models) => {
      await writeTenantAudit(models, {
        actorMemberId: actor.memberId,
        actorEmail: actor.email,
        action: 'featureFlag.updated',
        entityType: 'featureFlag',
        summary: `Updated feature flags: ${summary}.`,
      });
    });
  }

  return toFeatureFlagsDto(nextFlags);
}
