import { describe, expect, it } from 'vitest';
import { DEFAULT_BRANDING_COLORS, tenantBrandingSchema } from './branding.js';

describe('tenantBrandingSchema', () => {
  it('defaults to the warm TenantOS palette', () => {
    expect(DEFAULT_BRANDING_COLORS).toEqual({
      primaryColor: '#6F5849',
      secondaryColor: '#2B2119',
      accentColor: '#A78B71',
    });
    expect(tenantBrandingSchema.parse({})).toEqual({
      primaryColor: '#6F5849',
      secondaryColor: '#2B2119',
      accentColor: '#A78B71',
      logoUrl: '',
      tagline: '',
      borderRadius: 10,
    });
  });
});
