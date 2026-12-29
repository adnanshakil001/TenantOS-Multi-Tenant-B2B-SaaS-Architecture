import type { AuthMeResponse, LoginResponse } from '@tenantos/shared';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { apiGet, clearAccessToken, getAccessToken, setAuthLostHandler } from '../lib/apiClient';
import { AuthProvider, useAuth } from './AuthProvider';

const ME: AuthMeResponse = {
  user: { id: 'u1', email: 'ada@northwind.test', name: 'Ada Lovelace' },
  tenant: { slug: 'northwind', name: 'Northwind Labs' },
  member: { id: 'm1', status: 'active' },
  roles: [{ id: 'r1', key: 'manager', name: 'Manager' }],
  permissions: ['project:read'],
  featureFlags: { tasks: true, auditLog: false, customBranding: true },
};

const LOGIN: LoginResponse = {
  accessToken: 'login-token',
  user: ME.user,
  tenant: ME.tenant,
  permissions: ME.permissions,
};

function jsonResponse(status: number, body: unknown): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  } as unknown as Response;
}

function noContentResponse(): Response {
  return {
    ok: true,
    status: 204,
    json: async () => {
      throw new Error('No content');
    },
  } as unknown as Response;
}

function errorEnvelope(code: string, message: string) {
  return { error: { code, message, requestId: 'req-test' } };
}

function urlOf(input: RequestInfo | URL): string {
  if (typeof input === 'string') return input;
  if (input instanceof URL) return input.toString();
  return input.url;
}

interface RecordedCall {
  url: string;
  method: string;
  auth?: string;
  body?: Record<string, unknown>;
}

function makeFetch(handler: (call: RecordedCall) => Response | Promise<Response>) {
  const calls: RecordedCall[] = [];
  const fn = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
    const headers = (init?.headers ?? {}) as Record<string, string>;
    const call: RecordedCall = {
      url: urlOf(input),
      method: init?.method ?? 'GET',
      auth: headers.Authorization,
      body: typeof init?.body === 'string' ? (JSON.parse(init.body) as Record<string, unknown>) : undefined,
    };
    calls.push(call);
    return Promise.resolve(handler(call));
  });
  return { fn, calls };
}

function AuthProbe() {
  const auth = useAuth();
  return (
    <div>
      <span data-testid="status">{auth.status}</span>
      <span data-testid="session">{auth.session?.user.email ?? 'none'}</span>
      <span data-testid="error">{auth.error ?? ''}</span>
      <span data-testid="can-read">{String(auth.can('project:read'))}</span>
      <span data-testid="can-delete">{String(auth.can('project:delete'))}</span>
      <button
        type="button"
        onClick={() =>
          void auth
            .login({ email: 'ada@northwind.test', password: 'DemoPass!234' })
            .catch(() => undefined)
        }
      >
        login
      </button>
      <button type="button" onClick={() => void auth.logout()}>
        logout
      </button>
      <button type="button" onClick={() => void auth.retry()}>
        retry
      </button>
      <button type="button" onClick={() => void apiGet('/projects').catch(() => undefined)}>
        load projects
      </button>
    </div>
  );
}

function statusText() {
  return screen.getByTestId('status').textContent;
}

describe('AuthProvider', () => {
  beforeEach(() => {
    clearAccessToken();
    setAuthLostHandler(null);
    localStorage.clear();
    sessionStorage.clear();
  });

  afterEach(() => {
    cleanup();
    clearAccessToken();
    setAuthLostHandler(null);
    vi.unstubAllGlobals();
  });

  it('silently refreshes on mount, loads /auth/me, and exposes can()', async () => {
    const { fn, calls } = makeFetch((call) => {
      if (call.url.endsWith('/auth/refresh')) {
        return jsonResponse(200, { data: { accessToken: 'boot-token' } });
      }
      if (call.url.endsWith('/auth/me')) {
        return jsonResponse(200, { data: ME });
      }
      return jsonResponse(404, errorEnvelope('NOT_FOUND', 'Not found.'));
    });
    vi.stubGlobal('fetch', fn);

    render(
      <AuthProvider>
        <AuthProbe />
      </AuthProvider>,
    );

    expect(statusText()).toBe('loading');
    await waitFor(() => expect(statusText()).toBe('authenticated'));

    expect(screen.getByTestId('session').textContent).toBe('ada@northwind.test');
    expect(screen.getByTestId('can-read').textContent).toBe('true');
    expect(screen.getByTestId('can-delete').textContent).toBe('false');
    expect(getAccessToken()).toBe('boot-token');

    const refreshCall = calls.find((call) => call.url.endsWith('/auth/refresh'));
    const meCall = calls.find((call) => call.url.endsWith('/auth/me'));
    expect(refreshCall?.method).toBe('POST');
    expect(refreshCall?.auth).toBeUndefined();
    expect(meCall?.auth).toBe('Bearer boot-token');

    expect(localStorage.length).toBe(0);
    expect(sessionStorage.length).toBe(0);
  });

  it('settles on unauthenticated when there is no refresh cookie', async () => {
    const { fn, calls } = makeFetch(() =>
      jsonResponse(401, errorEnvelope('UNAUTHENTICATED', 'Refresh token is required.')),
    );
    vi.stubGlobal('fetch', fn);

    render(
      <AuthProvider>
        <AuthProbe />
      </AuthProvider>,
    );

    await waitFor(() => expect(statusText()).toBe('unauthenticated'));

    expect(screen.getByTestId('session').textContent).toBe('none');
    expect(screen.getByTestId('error').textContent).toBe('');
    expect(getAccessToken()).toBeNull();
    expect(calls).toHaveLength(1);
    expect(calls[0]?.url).toContain('/auth/refresh');
  });

  it('shows a retryable error when session bootstrap fails transiently', async () => {
    let fail = true;
    const { fn } = makeFetch((call) => {
      if (call.url.endsWith('/auth/refresh')) {
        return fail
          ? jsonResponse(500, errorEnvelope('INTERNAL_ERROR', 'Something went wrong.'))
          : jsonResponse(200, { data: { accessToken: 'retry-token' } });
      }
      if (call.url.endsWith('/auth/me')) {
        return jsonResponse(200, { data: ME });
      }
      return jsonResponse(404, errorEnvelope('NOT_FOUND', 'Not found.'));
    });
    vi.stubGlobal('fetch', fn);

    render(
      <AuthProvider>
        <AuthProbe />
      </AuthProvider>,
    );

    await waitFor(() => expect(statusText()).toBe('error'));
    expect(screen.getByTestId('error').textContent).toContain('temporarily unavailable');

    fail = false;
    fireEvent.click(screen.getByRole('button', { name: 'retry' }));

    await waitFor(() => expect(statusText()).toBe('authenticated'));
    expect(screen.getByTestId('error').textContent).toBe('');
    expect(getAccessToken()).toBe('retry-token');
  });

  it('logs in with credentials and logs out while keeping tokens out of storage', async () => {
    const { fn, calls } = makeFetch((call) => {
      if (call.url.endsWith('/auth/refresh')) {
        return jsonResponse(401, errorEnvelope('UNAUTHENTICATED', 'No session.'));
      }
      if (call.url.endsWith('/auth/login')) {
        return jsonResponse(200, { data: LOGIN });
      }
      if (call.url.endsWith('/auth/me')) {
        return call.auth === 'Bearer login-token'
          ? jsonResponse(200, { data: ME })
          : jsonResponse(401, errorEnvelope('UNAUTHENTICATED', 'Not signed in.'));
      }
      if (call.url.endsWith('/auth/logout')) {
        return noContentResponse();
      }
      return jsonResponse(404, errorEnvelope('NOT_FOUND', 'Not found.'));
    });
    vi.stubGlobal('fetch', fn);

    render(
      <AuthProvider>
        <AuthProbe />
      </AuthProvider>,
    );

    await waitFor(() => expect(statusText()).toBe('unauthenticated'));
    fireEvent.click(screen.getByRole('button', { name: 'login' }));
    await waitFor(() => expect(statusText()).toBe('authenticated'));

    expect(screen.getByTestId('session').textContent).toBe('ada@northwind.test');
    expect(getAccessToken()).toBe('login-token');
    expect(localStorage.length).toBe(0);
    expect(sessionStorage.length).toBe(0);

    const loginCall = calls.find((call) => call.url.endsWith('/auth/login'));
    expect(loginCall?.method).toBe('POST');
    expect(loginCall?.body).toEqual({
      email: 'ada@northwind.test',
      password: 'DemoPass!234',
    });

    fireEvent.click(screen.getByRole('button', { name: 'logout' }));
    await waitFor(() => expect(statusText()).toBe('unauthenticated'));

    expect(getAccessToken()).toBeNull();
    expect(screen.getByTestId('session').textContent).toBe('none');
    const logoutCall = calls.find((call) => call.url.endsWith('/auth/logout'));
    expect(logoutCall?.method).toBe('POST');
  });

  it('drops the session when a protected request cannot refresh', async () => {
    let refreshCount = 0;
    const { fn } = makeFetch((call) => {
      if (call.url.endsWith('/auth/refresh')) {
        refreshCount += 1;
        return refreshCount === 1
          ? jsonResponse(200, { data: { accessToken: 'boot-token' } })
          : jsonResponse(401, errorEnvelope('UNAUTHENTICATED', 'Session expired.'));
      }
      if (call.url.endsWith('/auth/me')) {
        return jsonResponse(200, { data: ME });
      }
      if (call.url.endsWith('/projects')) {
        return jsonResponse(401, errorEnvelope('UNAUTHENTICATED', 'Access token expired.'));
      }
      return jsonResponse(404, errorEnvelope('NOT_FOUND', 'Not found.'));
    });
    vi.stubGlobal('fetch', fn);

    render(
      <AuthProvider>
        <AuthProbe />
      </AuthProvider>,
    );

    await waitFor(() => expect(statusText()).toBe('authenticated'));

    fireEvent.click(screen.getByRole('button', { name: 'load projects' }));
    await waitFor(() => expect(statusText()).toBe('unauthenticated'));

    expect(getAccessToken()).toBeNull();
    expect(screen.getByTestId('session').textContent).toBe('none');
    expect(refreshCount).toBe(2);
  });
});
