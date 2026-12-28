import type { Response } from 'express';

export const REFRESH_COOKIE_NAME = 'tenantos_rt';
// Scoped to auth routes so the refresh cookie is not attached to business API calls.
export const REFRESH_COOKIE_PATH = '/api/v1/auth';

export interface RefreshCookieOptions {
  httpOnly: true;
  sameSite: 'lax';
  secure: boolean;
  path: string;
}

/**
 * Host-only by design: no `domain` attribute is ever set, so a refresh cookie issued on
 * northwind.lvh.me can never be sent to kestrel.lvh.me.
 */
export function refreshCookieOptions(nodeEnv: string): RefreshCookieOptions {
  return {
    httpOnly: true,
    sameSite: 'lax',
    secure: nodeEnv === 'production',
    path: REFRESH_COOKIE_PATH,
  };
}

export function setRefreshCookie(
  res: Response,
  token: string,
  nodeEnv: string,
  maxAgeMs: number,
): void {
  res.cookie(REFRESH_COOKIE_NAME, token, {
    ...refreshCookieOptions(nodeEnv),
    maxAge: maxAgeMs,
  });
}

export function clearRefreshCookie(res: Response, nodeEnv: string): void {
  res.clearCookie(REFRESH_COOKIE_NAME, refreshCookieOptions(nodeEnv));
}
