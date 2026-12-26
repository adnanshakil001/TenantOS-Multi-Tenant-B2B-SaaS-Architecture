import { z } from 'zod';

export const HEX_COLOR_REGEX = /^#[0-9a-fA-F]{6}$/;

export const tenantBrandingSchema = z
  .object({
    primaryColor: z.string().regex(HEX_COLOR_REGEX, 'Must be a 6-digit hex color').default('#2D4ED8'),
    secondaryColor: z
      .string()
      .regex(HEX_COLOR_REGEX, 'Must be a 6-digit hex color')
      .default('#1B2430'),
    accentColor: z.string().regex(HEX_COLOR_REGEX, 'Must be a 6-digit hex color').default('#0E8F7E'),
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
