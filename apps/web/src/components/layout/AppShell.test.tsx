import type { AuthMeResponse, LoginResponse, PublicTenantConfig } from '@tenantos/shared';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../../context/AuthProvider';
import { BrandingProvider } from '../../context/BrandingProvider';
import { ThemeProvider } from '../../context/ThemeContext';
import { clearAccessToken, getAccessToken, setAuthLostHandler } from '../../lib/apiClient';
import { RequireAuth } from '../guards/RequireAuth';
import { AppShell } from './AppShell';

const TENANT: PublicTenantConfig = {
  slug: 'northwind',
  name: 'Northwind Labs',
  branding: {
    primaryColor: '#6F5849',
    secondaryColor: '#2B2119',
    accentColor: '#A78B71',
    logoUrl: '',
    tagline: 'Build together',
    borderRadius: 10,
  },
};

const ME: AuthMeResponse = {
  user: { id: 'u1', email: 'ada@northwind.test', name: 'Ada Lovelace' },
  tenant: { slug: 'northwind', name: 'Northwind Labs' },
  member: { id: 'm1', status: 'active' },
  roles: [{ id: 'r1', key: 'manager', name: 'Manager' }],
  permissions: ['project:read', 'project:create'],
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

function storageDump(): string {
  return `${JSON.stringify(localStorage)}${JSON.stringify(sessionStorage)}`;
}

function renderTenantApp() {
  return render(
    <ThemeProvider>
      <BrandingProvider slug="northwind">
        <AuthProvider>
          <RequireAuth>
            <AppShell />
          </RequireAuth>
        </AuthProvider>
      </BrandingProvider>
    </ThemeProvider>,
  );
}

describe('Tenant auth shell', () => {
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

  it('signs in through the branded login page and renders the protected AppShell', async () => {
    const { fn, calls } = makeFetch((call) => {
      if (call.url.endsWith('/public/tenant-config')) {
        return jsonResponse(200, { data: TENANT });
      }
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

    renderTenantApp();

    const emailInput = await screen.findByLabelText('Work email');
    expect(screen.getByRole('heading', { name: 'Northwind Labs' })).toBeTruthy();
    expect(screen.getByText('Build together')).toBeTruthy();

    fireEvent.change(emailInput, { target: { value: '  Ada@Northwind.test  ' } });
    fireEvent.change(screen.getByLabelText('Password'), {
      target: { value: 'DemoPass!234' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));

    await waitFor(() =>
      expect(screen.getByRole('heading', { name: 'Welcome back, Ada' })).toBeTruthy(),
    );

    expect(screen.getByRole('heading', { name: 'Your access' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Workspace features' })).toBeTruthy();
    expect(screen.getByText('Manager')).toBeTruthy();
    expect(screen.getByText('project:read')).toBeTruthy();
    expect(screen.getByText('Session active')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Ada Lovelace' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Overview' }).getAttribute('aria-current')).toBe(
      'page',
    );
    expect(getAccessToken()).toBe('login-token');
    expect(storageDump()).not.toContain('login-token');

    const loginCall = calls.find((call) => call.url.endsWith('/auth/login'));
    expect(loginCall?.body).toEqual({
      email: 'ada@northwind.test',
      password: 'DemoPass!234',
    });

    const navButton = screen.getByLabelText('Open navigation');
    fireEvent.click(navButton);
    expect(navButton.getAttribute('aria-expanded')).toBe('true');
    expect(navButton.getAttribute('aria-label')).toBe('Close navigation');
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(navButton.getAttribute('aria-expanded')).toBe('false');
    expect(navButton.getAttribute('aria-label')).toBe('Open navigation');

    fireEvent.click(screen.getByRole('button', { name: 'Ada Lovelace' }));
    expect(screen.getByRole('menu', { name: 'Account' })).toBeTruthy();
    fireEvent.click(screen.getByRole('menuitem', { name: 'Sign out' }));

    await waitFor(() => expect(screen.getByLabelText('Work email')).toBeTruthy());

    expect(getAccessToken()).toBeNull();
    expect(screen.queryByRole('heading', { name: 'Welcome back, Ada' })).toBeNull();
    expect(calls.some((call) => call.url.endsWith('/auth/logout') && call.method === 'POST')).toBe(
      true,
    );
  });

  it('shows a friendly login error for invalid credentials and keeps the form usable', async () => {
    const { fn, calls } = makeFetch((call) => {
      if (call.url.endsWith('/public/tenant-config')) {
        return jsonResponse(200, { data: TENANT });
      }
      if (call.url.endsWith('/auth/refresh')) {
        return jsonResponse(401, errorEnvelope('UNAUTHENTICATED', 'No session.'));
      }
      if (call.url.endsWith('/auth/login')) {
        return jsonResponse(
          401,
          errorEnvelope('INVALID_CREDENTIALS', 'Email or password is incorrect.'),
        );
      }
      return jsonResponse(404, errorEnvelope('NOT_FOUND', 'Not found.'));
    });
    vi.stubGlobal('fetch', fn);

    renderTenantApp();

    fireEvent.change(await screen.findByLabelText('Work email'), {
      target: { value: 'ada@northwind.test' },
    });
    fireEvent.change(screen.getByLabelText('Password'), {
      target: { value: 'wrong-password' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toBe('Email or password is incorrect.');

    const emailInput = screen.getByLabelText('Work email') as HTMLInputElement;
    const passwordInput = screen.getByLabelText('Password') as HTMLInputElement;
    expect(emailInput.disabled).toBe(false);
    expect(passwordInput.disabled).toBe(false);
    expect(emailInput.getAttribute('aria-invalid')).toBe('true');
    expect(screen.getByRole('button', { name: 'Sign in' })).toBeTruthy();
    expect(getAccessToken()).toBeNull();
    expect(storageDump()).not.toContain('wrong-password');
    expect(calls.some((call) => call.url.endsWith('/auth/me'))).toBe(false);
  });
});
