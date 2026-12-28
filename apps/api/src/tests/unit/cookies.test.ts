import type { Response } from 'express';
import { describe, expect, it, vi } from 'vitest';
import {
  clearRefreshCookie,
  REFRESH_COOKIE_NAME,
  REFRESH_COOKIE_PATH,
  refreshCookieOptions,
  setRefreshCookie,
} from '../../lib/cookies.js';

describe('refresh cookie options', () => {
  it('is host-only, HttpOnly, SameSite=Lax, scoped to /api/v1/auth and Secure only in production', () => {
    const dev = refreshCookieOptions('development');
    expect(dev).toEqual({
      httpOnly: true,
      sameSite: 'lax',
      secure: false,
      path: REFRESH_COOKIE_PATH,
    });
    expect('domain' in dev).toBe(false);

    const prod = refreshCookieOptions('production');
    expect(prod.secure).toBe(true);
    expect('domain' in prod).toBe(false);
  });

  it('sets and clears the cookie without a Domain attribute', () => {
    const cookie = vi.fn();
    const clearCookie = vi.fn();
    const res = { cookie, clearCookie } as unknown as Response;

    setRefreshCookie(res, 'raw-token', 'production', 60_000);
    expect(cookie).toHaveBeenCalledWith(
      REFRESH_COOKIE_NAME,
      'raw-token',
      expect.objectContaining({
        httpOnly: true,
        sameSite: 'lax',
        secure: true,
        path: REFRESH_COOKIE_PATH,
        maxAge: 60_000,
      }),
    );
    const setOptions = cookie.mock.calls[0]![2] as Record<string, unknown>;
    expect('domain' in setOptions).toBe(false);

    clearRefreshCookie(res, 'production');
    expect(clearCookie).toHaveBeenCalledWith(REFRESH_COOKIE_NAME, {
      httpOnly: true,
      sameSite: 'lax',
      secure: true,
      path: REFRESH_COOKIE_PATH,
    });
  });
});
