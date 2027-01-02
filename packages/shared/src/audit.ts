import { z } from 'zod';

const queryPageSchema = z.preprocess(
  (value) => (value === '' || value === undefined ? 1 : value),
  z.coerce.number().int('Page must be a whole number').min(1, 'Page must be at least 1'),
);

const queryLimitSchema = z.preprocess(
  (value) => (value === '' || value === undefined ? 20 : value),
  z.coerce
    .number()
    .int('Limit must be a whole number')
    .min(1, 'Limit must be at least 1')
    .max(100, 'Limit must be at most 100'),
);

const optionalActionSchema = z.preprocess(
  (value) => (typeof value === 'string' && value.trim() === '' ? undefined : value),
  z
    .string()
    .trim()
    .min(1, 'Action filter cannot be empty')
    .max(100, 'Action filter must be at most 100 characters')
    .regex(/^[A-Za-z0-9_.-]+$/, 'Action filter contains invalid characters')
    .optional(),
);

export const listAuditLogsQuerySchema = z
  .object({
    action: optionalActionSchema,
    page: queryPageSchema,
    limit: queryLimitSchema,
  })
  .strict();

export type ListAuditLogsQuery = z.infer<typeof listAuditLogsQuerySchema>;

export interface AuditLogDto {
  id: string;
  actorMemberId?: string;
  actorEmail?: string;
  action: string;
  entityType: string;
  entityId?: string;
  summary: string;
  createdAt: string;
}
