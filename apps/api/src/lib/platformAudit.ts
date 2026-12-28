import mongoose, { type Types } from 'mongoose';
import { getMasterModels } from '../db/master.js';
import type { PlatformAuditEvent, PlatformAuditSeverity } from '../db/masterModels.js';
import { logger } from './logger.js';

export interface PlatformAuditInput {
  tenantId?: Types.ObjectId | string;
  tenantSlug?: string;
  actorUserId?: Types.ObjectId | string;
  event: PlatformAuditEvent;
  severity?: PlatformAuditSeverity;
  ip?: string;
  userAgent?: string;
  meta?: Record<string, unknown>;
}

/** Append-only control-plane audit trail; never lets an audit failure break the request. */
export async function writePlatformAudit(input: PlatformAuditInput): Promise<void> {
  try {
    const { PlatformAuditLog } = getMasterModels();
    await PlatformAuditLog.create({
      ...(input.tenantId ? { tenantId: input.tenantId } : {}),
      ...(input.tenantSlug ? { tenantSlug: input.tenantSlug } : {}),
      ...(input.actorUserId && mongoose.isValidObjectId(input.actorUserId)
        ? { actorUserId: input.actorUserId }
        : {}),
      event: input.event,
      severity: input.severity ?? 'info',
      ...(input.ip ? { ip: input.ip } : {}),
      ...(input.userAgent ? { userAgent: input.userAgent } : {}),
      meta: input.meta ?? {},
    });
  } catch (err) {
    logger.error({ err, event: input.event }, 'Failed to write platform audit log');
  }
}
