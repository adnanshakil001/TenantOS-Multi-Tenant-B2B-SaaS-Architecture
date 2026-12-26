import { validateTenantSlug } from '@tenantos/shared';

export type ParsedHost =
  | { kind: 'root' }
  | { kind: 'tenant'; slug: string }
  | { kind: 'invalid' };

export function normalizeHostname(rawHost: string | undefined): string {
  if (!rawHost) return '';
  const withoutPort = rawHost.split(':')[0] ?? '';
  return withoutPort.trim().toLowerCase().replace(/\.$/, '');
}

export function parseTenantHost(rawHost: string | undefined, baseDomain: string): ParsedHost {
  const hostname = normalizeHostname(rawHost);
  const base = normalizeHostname(baseDomain);

  if (!hostname || !base) {
    return { kind: 'invalid' };
  }

  if (hostname === base || hostname === `www.${base}`) {
    return { kind: 'root' };
  }

  const suffix = `.${base}`;
  if (!hostname.endsWith(suffix)) {
    return { kind: 'invalid' };
  }

  const label = hostname.slice(0, -suffix.length);
  // Reject multi-level subdomains like a.b.lvh.me
  if (!label || label.includes('.')) {
    return { kind: 'invalid' };
  }

  const check = validateTenantSlug(label);
  if (!check.valid) {
    return { kind: 'invalid' };
  }

  return { kind: 'tenant', slug: check.slug };
}
