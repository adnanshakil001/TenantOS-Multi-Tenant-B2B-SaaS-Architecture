export type HostMode =
  | { mode: 'root' }
  | { mode: 'tenant'; slug: string }
  | { mode: 'invalid' };

const SLUG_REGEX = /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/;

export function getBaseDomain(): string {
  const configured = import.meta.env.VITE_BASE_DOMAIN;
  return (typeof configured === 'string' && configured.trim() ? configured.trim() : 'lvh.me')
    .toLowerCase()
    .replace(/\.$/, '');
}

export function getApiBase(): string {
  const configured = import.meta.env.VITE_API_BASE;
  return typeof configured === 'string' && configured.trim() ? configured.trim() : '/api/v1';
}

export function resolveHostMode(rawHost: string, baseDomain: string = getBaseDomain()): HostMode {
  const hostname = (rawHost.split(':')[0] ?? '').trim().toLowerCase().replace(/\.$/, '');
  const base = baseDomain.trim().toLowerCase().replace(/\.$/, '');

  if (!hostname || !base) return { mode: 'invalid' };
  if (hostname === base || hostname === `www.${base}`) return { mode: 'root' };

  const suffix = `.${base}`;
  if (!hostname.endsWith(suffix)) return { mode: 'invalid' };

  const label = hostname.slice(0, -suffix.length);
  if (
    !label ||
    label.includes('.') ||
    label.length < 3 ||
    label.length > 30 ||
    label.includes('--') ||
    !SLUG_REGEX.test(label)
  ) {
    return { mode: 'invalid' };
  }

  return { mode: 'tenant', slug: label };
}
