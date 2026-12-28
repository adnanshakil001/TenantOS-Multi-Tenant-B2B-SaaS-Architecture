import { describe, expect, it } from 'vitest';
import { tenantDbName, validateTenantSlug } from './tenant.js';

describe('tenant slug & dbName helpers', () => {
  it('accepts valid tenant slugs', () => {
    expect(validateTenantSlug('northwind')).toEqual({ valid: true, slug: 'northwind' });
    expect(validateTenantSlug('  Kestrel-Labs  ')).toEqual({ valid: true, slug: 'kestrel-labs' });
  });

  it('rejects invalid and reserved slugs', () => {
    expect(validateTenantSlug('ab')).toEqual({ valid: false, reason: 'invalid' });
    expect(validateTenantSlug('foo--bar')).toEqual({ valid: false, reason: 'invalid' });
    expect(validateTenantSlug('-abc')).toEqual({ valid: false, reason: 'invalid' });
    expect(validateTenantSlug('admin')).toEqual({ valid: false, reason: 'reserved' });
    expect(validateTenantSlug('api')).toEqual({ valid: false, reason: 'reserved' });
    // Must never derive `tenantos_master`, which is the control-plane database name.
    expect(validateTenantSlug('master')).toEqual({ valid: false, reason: 'reserved' });
  });

  it('derives isolated dbName safely', () => {
    expect(tenantDbName('northwind')).toBe('tenantos_northwind');
    expect(tenantDbName('kestrel-labs')).toBe('tenantos_kestrel_labs');
    expect(() => tenantDbName('admin')).toThrow();
  });
});
