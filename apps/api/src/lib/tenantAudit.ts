import type { Request } from 'express';
import type { Types } from 'mongoose';
import type { TenantModels } from '../db/tenantModels.js';

export interface TenantActor {
  memberId: Types.ObjectId;
  email: string;
  permissions: string[];
}

export function actorFromRequest(req: Request): TenantActor {
  const auth = req.auth!;
  return {
    memberId: auth.member._id,
    email: auth.member.email,
    permissions: auth.permissions,
  };
}

export interface TenantAuditInput {
  actorMemberId?: Types.ObjectId | string;
  actorEmail?: string;
  action: string;
  entityType: string;
  entityId?: string;
  summary: string;
}

/** Appends a tenant-scoped audit row inside the caller's already-isolated tenant models. */
export async function writeTenantAudit(
  models: TenantModels,
  input: TenantAuditInput,
): Promise<void> {
  await models.TenantAuditLog.create({
    ...(input.actorMemberId ? { actorMemberId: input.actorMemberId } : {}),
    ...(input.actorEmail ? { actorEmail: input.actorEmail } : {}),
    action: input.action,
    entityType: input.entityType,
    ...(input.entityId ? { entityId: input.entityId } : {}),
    summary: input.summary,
  });
}
