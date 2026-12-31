import { describe, expect, it } from 'vitest';
import {
  createRoleSchema,
  listMembersQuerySchema,
  updateMemberSchema,
  updateRoleSchema,
} from './rbac.js';

describe('RBAC shared schemas', () => {
  it('normalizes role input and dedupes permissions', () => {
    const parsed = createRoleSchema.parse({
      name: '  Billing Manager  ',
      description: ' Handles invoices ',
      permissions: ['billing:read', 'project:read', 'billing:read'],
    });
    expect(parsed).toEqual({
      name: 'Billing Manager',
      description: 'Handles invoices',
      permissions: ['billing:read', 'project:read'],
    });
  });

  it('rejects invalid role payloads and unknown fields', () => {
    expect(() =>
      createRoleSchema.parse({ name: 'A', permissions: ['project:read'] }),
    ).toThrow();
    expect(() => createRoleSchema.parse({ name: 'Billing', permissions: [] })).toThrow();
    expect(() =>
      createRoleSchema.parse({
        name: 'Billing',
        permissions: ['project:read'],
        isSystem: true,
      }),
    ).toThrow();
    expect(() => updateRoleSchema.parse({})).toThrow();
    expect(() =>
      updateRoleSchema.parse({ name: 'Billing', permissions: ['billing:read'] }),
    ).not.toThrow();
  });

  it('validates and dedupes member updates', () => {
    const idA = 'a'.repeat(24);
    const idB = 'b'.repeat(24);
    expect(updateMemberSchema.parse({ roleIds: [idA, idB, idA] })).toEqual({
      roleIds: [idA, idB],
    });
    expect(() => updateMemberSchema.parse({})).toThrow();
    expect(() => updateMemberSchema.parse({ roleIds: [] })).toThrow();
    expect(() => updateMemberSchema.parse({ roleIds: ['not-an-id'] })).toThrow();
    expect(() => updateMemberSchema.parse({ status: 'deleted' })).toThrow();
    expect(() =>
      updateMemberSchema.parse({ status: 'active', userId: 'a'.repeat(24) }),
    ).toThrow();
  });

  it('defaults and caps member list pagination', () => {
    expect(listMembersQuerySchema.parse({})).toEqual({ page: 1, limit: 20 });
    expect(listMembersQuerySchema.parse({ page: '2', limit: '100' })).toEqual({
      page: 2,
      limit: 100,
    });
    expect(() => listMembersQuerySchema.parse({ limit: '101' })).toThrow();
    expect(() => listMembersQuerySchema.parse({ page: '0' })).toThrow();
    expect(() => listMembersQuerySchema.parse({ status: 'active' })).toThrow();
  });
});
