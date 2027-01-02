import type { ApiListMeta, AuditLogDto, ListAuditLogsQuery } from '@tenantos/shared';
import type { TenantAuditLogDoc } from '../../db/tenantModels.js';
import { tenantPool } from '../../db/tenantPool.js';

export interface AuditLogListResult {
  data: AuditLogDto[];
  meta: ApiListMeta;
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function toAuditLogDto(row: TenantAuditLogDoc): AuditLogDto {
  return {
    id: String(row._id),
    ...(row.actorMemberId ? { actorMemberId: String(row.actorMemberId) } : {}),
    ...(row.actorEmail ? { actorEmail: row.actorEmail } : {}),
    action: row.action,
    entityType: row.entityType,
    ...(row.entityId ? { entityId: row.entityId } : {}),
    summary: row.summary,
    createdAt: row.createdAt.toISOString(),
  };
}

export async function listAuditLogs(
  dbName: string,
  query: ListAuditLogsQuery,
): Promise<AuditLogListResult> {
  return tenantPool.withTenantDb(dbName, async (models) => {
    const filter: { action?: RegExp } = {};
    if (query.action) {
      // Exact action (`invite.created`) or an action group (`role` -> role.*).
      filter.action = new RegExp(`^${escapeRegex(query.action)}(?:\\.|$)`);
    }
    const skip = (query.page - 1) * query.limit;
    const [total, rows] = await Promise.all([
      models.TenantAuditLog.countDocuments(filter),
      models.TenantAuditLog.find(filter)
        .sort({ createdAt: -1, _id: -1 })
        .skip(skip)
        .limit(query.limit)
        .lean<TenantAuditLogDoc[]>(),
    ]);
    return {
      data: rows.map(toAuditLogDto),
      meta: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages: Math.ceil(total / query.limit),
      },
    };
  });
}
