import { describe, expect, it } from 'vitest';
import { listAuditLogsQuerySchema } from './audit.js';

describe('audit log shared schemas', () => {
  it('defaults pagination and normalizes optional action filters', () => {
    expect(listAuditLogsQuerySchema.parse({})).toEqual({
      action: undefined,
      page: 1,
      limit: 20,
    });
    expect(listAuditLogsQuerySchema.parse({ action: ' role ', page: '2', limit: '50' })).toEqual({
      action: 'role',
      page: 2,
      limit: 50,
    });
    expect(listAuditLogsQuerySchema.parse({ action: '' })).toEqual({
      action: undefined,
      page: 1,
      limit: 20,
    });
    expect(listAuditLogsQuerySchema.parse({ action: 'invite.created' }).action).toBe(
      'invite.created',
    );
    expect(listAuditLogsQuerySchema.parse({ action: 'featureFlag' }).action).toBe('featureFlag');
  });

  it('rejects invalid pagination, unsafe action filters, and unknown fields', () => {
    expect(() => listAuditLogsQuerySchema.parse({ limit: '101' })).toThrow();
    expect(() => listAuditLogsQuerySchema.parse({ page: '0' })).toThrow();
    expect(() => listAuditLogsQuerySchema.parse({ action: 'role.$ne' })).toThrow();
    expect(() => listAuditLogsQuerySchema.parse({ action: 'role created' })).toThrow();
    expect(() => listAuditLogsQuerySchema.parse({ entityType: 'role' })).toThrow();
  });
});
