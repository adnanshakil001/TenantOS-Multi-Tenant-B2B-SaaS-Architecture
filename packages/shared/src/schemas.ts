import { z } from 'zod';
import { HEX_COLOR_REGEX } from './branding.js';

export const provisionTenantSchema = z
  .object({
    slug: z.string().trim().toLowerCase().min(1, 'Slug is required'),
    name: z.string().trim().min(2, 'Workspace name is required').max(60),
    ownerName: z.string().trim().min(2, 'Your name is required').max(80),
    ownerEmail: z.string().trim().toLowerCase().email('Valid email is required').max(120),
    ownerPassword: z.string().min(8, 'Password must be at least 8 characters').max(72),
    primaryColor: z.string().regex(HEX_COLOR_REGEX, 'Must be a 6-digit hex color').optional(),
    secondaryColor: z.string().regex(HEX_COLOR_REGEX, 'Must be a 6-digit hex color').optional(),
    accentColor: z.string().regex(HEX_COLOR_REGEX, 'Must be a 6-digit hex color').optional(),
    tagline: z.string().trim().max(120).optional(),
  })
  .strict();

export type ProvisionTenantInput = z.infer<typeof provisionTenantSchema>;

export interface ProvisionTenantResponse {
  slug: string;
  name: string;
  url: string;
}
