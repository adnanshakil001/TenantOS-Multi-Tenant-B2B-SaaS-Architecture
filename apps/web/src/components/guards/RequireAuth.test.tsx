import type { AuthMeResponse } from '@tenantos/shared';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../../context/AuthProvider';
import { clearAccessToken, getAccessToken, setAuthLostHandler } from '../../lib/apiClient';
import { RequireAuth } from './RequireAuth';

const ME: AuthMeResponse = {
  user: { id: 'u1', email: 'ada@northwind.test', name: 'Ada Lovelace' },
  tenant: { slug: 'northwind', name: 'Northwind Labs' },
  member: { id: 'm1', status: 'active' },
  roles: [{ id: 'r1', key: 'manager', name: 'Manager' }],
  permissions: ['project:read'],
  featureFlags: { tasks: true, auditLog: false, customBranding: true },
};

function jsonResponse(status: number, body: unknown): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  } as unknown as Response;
}

function urlOf(input: RequestInfo | URL): string {
  if (typeof input === 'string') return input;
  if (input instanceof URL) return input.toString();
  return input.url;
}

describe('RequireAuth', () => {
  beforeEach(() => {
    clearAccessToken();
    setAuthLostHandler(null);
  });

  afterEach(() => {
    cleanup();
    clearAccessToken();
    setAuthLostHandler(null);
    vi.unstubAllGlobals();
  });

  it('shows a loading gate, then a retryable error, then protected children', async () => {
    let refreshCalls = 0;
    let resolvePendingRefresh!: (response: Response) => void;

    const fetchMock = vi.fn((input: RequestInfo | URL) => {
      const url = urlOf(input);
      if (url.endsWith('/auth/refresh')) {
        refreshCalls += 1;
        if (refreshCalls === 1) {
          return new Promise<Response>((resolve) => {
            resolvePendingRefresh = resolve;
          });
        }
        return Promise.resolve(jsonResponse(200, { data: { accessToken: 'retry-token' } }));
      }
      if (url.endsWith('/auth/me')) {
        return Promise.resolve(jsonResponse(200, { data: ME }));
      }
      return Promise.resolve(
        jsonResponse(500, { error: { code: 'INTERNAL_ERROR', message: 'Unexpected error.' } }),
      );
    });
    vi.stubGlobal('fetch', fetchMock);

    render(
      <AuthProvider>
        <RequireAuth>
          <p>Protected content</p>
        </RequireAuth>
      </AuthProvider>,
    );

    expect(screen.getByLabelText('Checking your session')).toBeTruthy();
    expect(screen.queryByText('Protected content')).toBeNull();

    resolvePendingRefresh(
      jsonResponse(500, { error: { code: 'INTERNAL_ERROR', message: 'Unexpected error.' } }),
    );

    await waitFor(() =>
      expect(screen.getByRole('heading', { name: 'Could not verify your session' })).toBeTruthy(),
    );
    expect(screen.getByRole('alert').textContent).toContain('temporarily unavailable');
    expect(screen.getByRole('link', { name: 'Back to TenantOS' })).toBeTruthy();
    expect(screen.queryByText('Protected content')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));

    await waitFor(() => expect(screen.getByText('Protected content')).toBeTruthy());
    expect(getAccessToken()).toBe('retry-token');
    expect(refreshCalls).toBe(2);
  });
});
