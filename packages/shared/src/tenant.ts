import { z } from 'zod';

export const TENANT_SLUG_REGEX = /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/;
export const TENANT_DB_NAME_REGEX = /^tenantos_[a-z0-9_]{3,40}$/;

export const RESERVED_SUBDOMAINS = new Set([
  'www',
  'api',
  'app',
  'admin',
  'root',
  'mail',
  'ftp',
  'cdn',
  'static',
  'assets',
  'status',
  'docs',
  'blog',
  'help',
  'support',
  'billing',
  'auth',
  'login',
  'signup',
  'dashboard',
  'localhost',
  'lvh',
  'test',
  'master',
]);

export type SlugValidationResult =
  | { valid: true; slug: string }
  | { valid: false; reason: 'invalid' | 'reserved' };

export function validateTenantSlug(raw: string): SlugValidationResult {
  const slug = raw.trim().toLowerCase();
  if (slug.length < 3 || slug.length > 30 || slug.includes('--') || !TENANT_SLUG_REGEX.test(slug)) {
    return { valid: false, reason: 'invalid' };
  }
  if (RESERVED_SUBDOMAINS.has(slug)) {
    return { valid: false, reason: 'reserved' };
  }
  return { valid: true, slug };
}

export function tenantDbName(slug: string): string {
  const result = validateTenantSlug(slug);
  if (!result.valid) {
    throw new Error(`Invalid tenant slug for dbName derivation: ${result.reason}`);
  }
  const dbName = `tenantos_${result.slug.replace(/-/g, '_')}`;
  if (!TENANT_DB_NAME_REGEX.test(dbName)) {
    throw new Error(`Derived dbName failed safety pattern: ${dbName}`);
  }
  return dbName;
}

export const tenantSlugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .refine((value) => validateTenantSlug(value).valid, {
    message: 'Slug must be 3–30 lowercase alphanumeric/hyphen chars and not reserved',
  });
