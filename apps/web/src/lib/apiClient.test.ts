import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ApiError,
  apiGet,
  apiPost,
  clearAccessToken,
  getAccessToken,
  setAccessToken,
  setAuthLostHandler,
} from './apiClient';

function jsonResponse(status: number, body: unknown): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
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

function authHeader(call: [string, RequestInit | undefined]): string | undefined {
  const headers = call[1]?.headers as Record<string, string> | undefined;
  return headers?.Authorization;
}

describe('apiClient', () => {
  beforeEach(() => {
    clearAccessToken();
    setAuthLostHandler(null);
    localStorage.clear();
    sessionStorage.clear();
  });

  afterEach(() => {
    clearAccessToken();
    setAuthLostHandler(null);
    vi.unstubAllGlobals();
  });

  it('keeps access tokens in memory and never persists them in Web Storage', async () => {
    setAccessToken('secret-access-token');
    expect(getAccessToken()).toBe('secret-access-token');
    expect(localStorage.length).toBe(0);
    expect(sessionStorage.length).toBe(0);

    clearAccessToken();
    const fetchMock = vi
      .fn()
      .mockResolvedValue(
        jsonResponse(200, { data: { accessToken: 'login-access-token' } }),
      );
    vi.stubGlobal('fetch', fetchMock);

    await expect(
      apiPost('/auth/login', { email: 'ada@northwind.test', password: 'DemoPass!234' }),
    ).resolves.toEqual({ accessToken: 'login-access-token' });

    expect(getAccessToken()).toBeNull();
    expect(localStorage.length).toBe(0);
    expect(sessionStorage.length).toBe(0);
    expect(JSON.stringify(localStorage)).not.toContain('login-access-token');
    expect(JSON.stringify(sessionStorage)).not.toContain('login-access-token');
  });

  it('single-flights refresh on concurrent 401s and retries each request once', async () => {
    setAccessToken('stale-token');
    const authLost = vi.fn();
    setAuthLostHandler(authLost);

    let resolveRefresh!: (response: Response) => void;
    const refreshPending = new Promise<Response>((resolve) => {
      resolveRefresh = resolve;
    });

    const calls: Array<[string, RequestInit | undefined]> = [];
    const fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      const url = urlOf(input);
      const call: [string, RequestInit | undefined] = [url, init];
      calls.push(call);

      if (url.endsWith('/auth/refresh')) return refreshPending;
      if (url.endsWith('/projects')) {
        return Promise.resolve(
          authHeader(call) === 'Bearer fresh-token'
            ? jsonResponse(200, { data: { items: ['demo'] } })
            : jsonResponse(401, errorEnvelope('UNAUTHENTICATED', 'Access token expired.')),
        );
      }
      throw new Error(`Unexpected URL ${url}`);
    });
    vi.stubGlobal('fetch', fetchMock);

    const first = apiGet<{ items: string[] }>('/projects');
    const second = apiGet<{ items: string[] }>('/projects');

    await vi.waitFor(() => {
      expect(calls.filter(([url]) => url.endsWith('/auth/refresh'))).toHaveLength(1);
      expect(calls.filter(([url]) => url.endsWith('/projects'))).toHaveLength(2);
    });

    resolveRefresh(jsonResponse(200, { data: { accessToken: 'fresh-token' } }));

    await expect(Promise.all([first, second])).resolves.toEqual([
      { items: ['demo'] },
      { items: ['demo'] },
    ]);

    const refreshCalls = calls.filter(([url]) => url.endsWith('/auth/refresh'));
    const projectCalls = calls.filter(([url]) => url.endsWith('/projects'));

    expect(refreshCalls).toHaveLength(1);
    expect(authHeader(refreshCalls[0]!)).toBeUndefined();
    expect(projectCalls).toHaveLength(4);
    expect(projectCalls.filter((call) => authHeader(call) === 'Bearer stale-token')).toHaveLength(2);
    expect(projectCalls.filter((call) => authHeader(call) === 'Bearer fresh-token')).toHaveLength(2);
    expect(getAccessToken()).toBe('fresh-token');
    expect(authLost).not.toHaveBeenCalled();
  });

  it('stops after one retry and signals lost auth when the retried request is still 401', async () => {
    setAccessToken('stale-token');
    const authLost = vi.fn();
    setAuthLostHandler(authLost);

    const calls: string[] = [];
    const fetchMock = vi.fn((input: RequestInfo | URL) => {
      const url = urlOf(input);
      calls.push(url);
      if (url.endsWith('/auth/refresh')) {
        return Promise.resolve(jsonResponse(200, { data: { accessToken: 'fresh-token' } }));
      }
      return Promise.resolve(jsonResponse(401, errorEnvelope('UNAUTHENTICATED', 'Not signed in.')));
    });
    vi.stubGlobal('fetch', fetchMock);

    await expect(apiGet('/projects')).rejects.toMatchObject({
      status: 401,
      code: 'UNAUTHENTICATED',
    });

    expect(calls.filter((url) => url.endsWith('/auth/refresh'))).toHaveLength(1);
    expect(calls.filter((url) => url.endsWith('/projects'))).toHaveLength(2);
    expect(getAccessToken()).toBeNull();
    expect(authLost).toHaveBeenCalledTimes(1);
  });

  it('does not retry when refresh itself is rejected', async () => {
    setAccessToken('stale-token');
    const authLost = vi.fn();
    setAuthLostHandler(authLost);

    const calls: string[] = [];
    const fetchMock = vi.fn((input: RequestInfo | URL) => {
      const url = urlOf(input);
      calls.push(url);
      return Promise.resolve(
        jsonResponse(401, errorEnvelope('UNAUTHENTICATED', 'Refresh token is required.')),
      );
    });
    vi.stubGlobal('fetch', fetchMock);

    const result = apiGet('/projects');
    await expect(result).rejects.toBeInstanceOf(ApiError);
    await expect(result).rejects.toMatchObject({ status: 401, code: 'UNAUTHENTICATED' });

    expect(calls.filter((url) => url.endsWith('/projects'))).toHaveLength(1);
    expect(calls.filter((url) => url.endsWith('/auth/refresh'))).toHaveLength(1);
    expect(getAccessToken()).toBeNull();
    expect(authLost).toHaveBeenCalledTimes(1);
  });

  it('never refreshes on auth endpoints and surfaces the API error envelope', async () => {
    const calls: string[] = [];
    const fetchMock = vi.fn((input: RequestInfo | URL) => {
      const url = urlOf(input);
      calls.push(url);
      return Promise.resolve(
        jsonResponse(401, errorEnvelope('INVALID_CREDENTIALS', 'Email or password is incorrect.')),
      );
    });
    vi.stubGlobal('fetch', fetchMock);

    await expect(
      apiPost('/auth/login', { email: 'ada@northwind.test', password: 'wrong-password' }),
    ).rejects.toMatchObject({
      status: 401,
      code: 'INVALID_CREDENTIALS',
      message: 'Email or password is incorrect.',
      requestId: 'req-test',
    });

    expect(calls).toHaveLength(1);
    expect(calls[0]).toContain('/auth/login');
  });

  it('maps network failures to a friendly ApiError', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));

    await expect(apiGet('/projects')).rejects.toMatchObject({
      status: 0,
      code: 'NETWORK_ERROR',
    });

    await expect(apiGet('/projects')).rejects.toMatchObject({
      message: expect.stringContaining('Check your connection'),
    });
  });
});
