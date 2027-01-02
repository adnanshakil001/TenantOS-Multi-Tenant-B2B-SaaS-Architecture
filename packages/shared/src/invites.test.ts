import { describe, expect, it } from 'vitest';
import {
  acceptInviteSchema,
  createInviteSchema,
  INVITE_TTL_DAYS,
  listInvitesQuerySchema,
} from './invites.js';

describe('invite shared schemas', () => {
  it('normalizes invite email and dedupes role ids', () => {
    const idA = 'a'.repeat(24);
    const idB = 'b'.repeat(24);
    expect(
      createInviteSchema.parse({
        email: '  New.User@Northwind.TEST ',
        roleIds: [idA, idB, idA],
      }),
    ).toEqual({
      email: 'new.user@northwind.test',
      roleIds: [idA, idB],
    });
  });

  it('rejects invalid invite payloads and unknown fields', () => {
    const id = 'a'.repeat(24);
    expect(() => createInviteSchema.parse({ email: 'not-an-email', roleIds: [id] })).toThrow();
    expect(() => createInviteSchema.parse({ email: 'a@b.test', roleIds: [] })).toThrow();
    expect(() => createInviteSchema.parse({ email: 'a@b.test', roleIds: ['not-an-id'] })).toThrow();
    expect(() =>
      createInviteSchema.parse({
        email: 'a@b.test',
        roleIds: [id],
        tenantSlug: 'kestrel',
      }),
    ).toThrow();
  });

  it('validates invite acceptance tokens, optional names, and passwords', () => {
    const token = 't'.repeat(43);
    expect(acceptInviteSchema.parse({ token: `  ${token}  `, password: 'Password!123' })).toEqual({
      token,
      password: 'Password!123',
    });
    expect(
      acceptInviteSchema.parse({
        token,
        name: '  New Member ',
        password: 'Password!123',
      }),
    ).toEqual({
      token,
      name: 'New Member',
      password: 'Password!123',
    });
    expect(
      acceptInviteSchema.parse({
        token,
        name: '   ',
        password: 'Password!123',
      }),
    ).toEqual({ token, name: undefined, password: 'Password!123' });

    expect(() => acceptInviteSchema.parse({ token: '', password: 'Password!123' })).toThrow();
    expect(() => acceptInviteSchema.parse({ token, name: 'X', password: 'Password!123' })).toThrow();
    expect(() => acceptInviteSchema.parse({ token, password: 'short' })).toThrow();
    expect(() =>
      acceptInviteSchema.parse({ token, password: 'p'.repeat(73) }),
    ).toThrow();
    expect(() =>
      acceptInviteSchema.parse({
        token,
        password: 'Password!123',
        email: 'a@b.test',
      }),
    ).toThrow();
  });

  it('defaults and caps invite list pagination', () => {
    expect(listInvitesQuerySchema.parse({})).toEqual({ page: 1, limit: 20 });
    expect(listInvitesQuerySchema.parse({ page: '3', limit: '100' })).toEqual({
      page: 3,
      limit: 100,
    });
    expect(() => listInvitesQuerySchema.parse({ limit: '101' })).toThrow();
    expect(() => listInvitesQuerySchema.parse({ page: '0' })).toThrow();
    expect(() => listInvitesQuerySchema.parse({ email: 'a@b.test' })).toThrow();
    expect(INVITE_TTL_DAYS).toBe(7);
  });
});
