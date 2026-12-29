import { z } from 'zod';

export const HEX_COLOR_REGEX = /^#[0-9a-fA-F]{6}$/;

export const DEFAULT_BRANDING_COLORS = {
  primaryColor: '#6F5849',
  secondaryColor: '#2B2119',
  accentColor: '#A78B71',
} as const;

export const tenantBrandingSchema = z
  .object({
    primaryColor: z
      .string()
      .regex(HEX_COLOR_REGEX, 'Must be a 6-digit hex color')
      .default(DEFAULT_BRANDING_COLORS.primaryColor),
    secondaryColor: z
      .string()
      .regex(HEX_COLOR_REGEX, 'Must be a 6-digit hex color')
      .default(DEFAULT_BRANDING_COLORS.secondaryColor),
    accentColor: z
      .string()
      .regex(HEX_COLOR_REGEX, 'Must be a 6-digit hex color')
      .default(DEFAULT_BRANDING_COLORS.accentColor),
    logoUrl: z
      .string()
      .trim()
      .max(500)
      .refine((v) => v === '' || v.startsWith('https://'), {
        message: 'Logo URL must be empty or start with https://',
      })
      .default(''),
    tagline: z.string().trim().max(120).default(''),
    borderRadius: z.number().int().min(0).max(24).default(10),
  })
  .strict();

export type TenantBranding = z.infer<typeof tenantBrandingSchema>;

export interface PublicTenantConfig {
  slug: string;
  name: string;
  branding: TenantBranding;
}

export interface SlugCheckResponse {
  available: boolean;
  reason?: 'invalid' | 'reserved' | 'taken';
}
