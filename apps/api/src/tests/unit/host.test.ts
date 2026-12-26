import { describe, expect, it } from 'vitest';
import { normalizeHostname, parseTenantHost } from '../../lib/host.js';

describe('host parsing', () => {
  it('normalizes port, case, and trailing dot', () => {
    expect(normalizeHostname('NorthWind.LVH.ME:5173')).toBe('northwind.lvh.me');
    expect(normalizeHostname('lvh.me.')).toBe('lvh.me');
  });

  it('recognizes root and www hosts', () => {
    expect(parseTenantHost('lvh.me:5173', 'lvh.me')).toEqual({ kind: 'root' });
    expect(parseTenantHost('www.lvh.me', 'lvh.me')).toEqual({ kind: 'root' });
  });

  it('extracts valid single-label tenant slugs', () => {
    expect(parseTenantHost('northwind.lvh.me:5173', 'lvh.me')).toEqual({
      kind: 'tenant',
      slug: 'northwind',
    });
    expect(parseTenantHost('kestrel-labs.lvh.me', 'lvh.me')).toEqual({
      kind: 'tenant',
      slug: 'kestrel-labs',
    });
  });

  it('rejects multi-level, reserved, invalid, or foreign hosts', () => {
    expect(parseTenantHost('a.b.lvh.me', 'lvh.me')).toEqual({ kind: 'invalid' });
    expect(parseTenantHost('admin.lvh.me', 'lvh.me')).toEqual({ kind: 'invalid' });
    expect(parseTenantHost('ab.lvh.me', 'lvh.me')).toEqual({ kind: 'invalid' });
    expect(parseTenantHost('northwind.evil.com', 'lvh.me')).toEqual({ kind: 'invalid' });
    expect(parseTenantHost(undefined, 'lvh.me')).toEqual({ kind: 'invalid' });
  });
});
