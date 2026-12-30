import type { ApiErrorDetail, ApiListEnvelope, ErrorCode } from '@tenantos/shared';
import { getApiBase } from './host';

export type HttpMethod = 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';

export interface ApiRequestOptions {
  method?: HttpMethod;
  body?: unknown;
  headers?: Record<string, string>;
  signal?: AbortSignal;
}

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly requestId?: string;
  readonly details?: ApiErrorDetail[];

  constructor(
    status: number,
    code: string,
    message: string,
    requestId?: string,
    details?: ApiErrorDetail[],
  ) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.requestId = requestId;
    this.details = details;
  }
}

// Access tokens live in module memory only. Never mirror them into Web Storage or cookies.
let accessToken: string | null = null;
let refreshPromise: Promise<string | null> | null = null;
let authLostHandler: (() => void) | null = null;

const NO_REFRESH_PATHS = new Set(['/auth/login', '/auth/refresh', '/auth/logout']);

export function setAccessToken(token: string | null): void {
  accessToken = token;
}

export function clearAccessToken(): void {
  accessToken = null;
}

export function getAccessToken(): string | null {
  return accessToken;
}

export function setAuthLostHandler(handler: (() => void) | null): void {
  authLostHandler = handler;
}

function apiUrl(path: string): string {
  const base = getApiBase().replace(/\/+$/, '');
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  return `${base}${normalizedPath}`;
}

function toApiError(status: number, body: unknown): ApiError {
  const envelope =
    body && typeof body === 'object' && 'error' in body
      ? (body as { error?: { code?: unknown; message?: unknown; requestId?: unknown; details?: unknown } })
          .error
      : undefined;

  const code =
    typeof envelope?.code === 'string'
      ? (envelope.code as ErrorCode | string)
      : status === 401
        ? 'UNAUTHENTICATED'
        : 'REQUEST_FAILED';
  const message =
    typeof envelope?.message === 'string' && envelope.message.trim()
      ? envelope.message
      : `Request failed with status ${status}.`;
  const requestId = typeof envelope?.requestId === 'string' ? envelope.requestId : undefined;
  const details = Array.isArray(envelope?.details)
    ? (envelope.details as ApiErrorDetail[])
    : undefined;

  return new ApiError(status, code, message, requestId, details);
}

async function send(
  path: string,
  options: ApiRequestOptions,
  token: string | null,
): Promise<Response> {
  const headers: Record<string, string> = {
    Accept: 'application/json',
    ...options.headers,
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const init: RequestInit = {
    method: options.method ?? 'GET',
    headers,
    credentials: 'include',
  };

  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
    init.body = JSON.stringify(options.body);
  }
  if (options.signal) {
    init.signal = options.signal;
  }

  try {
    return await fetch(apiUrl(path), init);
  } catch {
    throw new ApiError(
      0,
      'NETWORK_ERROR',
      'Could not reach the TenantOS API. Check your connection and try again.',
    );
  }
}

async function readJson(response: Response): Promise<unknown> {
  if (response.status === 204) return undefined;
  return response.json().catch(() => null);
}

async function readError(response: Response): Promise<ApiError> {
  const body = await readJson(response);
  return toApiError(response.status, body);
}

export function refreshAccessToken(): Promise<string | null> {
  if (!refreshPromise) {
    refreshPromise = (async () => {
      const response = await send('/auth/refresh', { method: 'POST' }, null);
      if (response.ok) {
        const body = await readJson(response);
        const token =
          body && typeof body === 'object' && 'data' in body
            ? (body as { data?: { accessToken?: unknown } }).data?.accessToken
            : undefined;
        if (typeof token !== 'string' || token.length === 0) {
          clearAccessToken();
          throw new ApiError(500, 'INTERNAL_ERROR', 'The API returned an invalid session response.');
        }
        accessToken = token;
        return token;
      }

      const error = await readError(response);
      if (response.status === 401 || response.status === 403) {
        clearAccessToken();
        return null;
      }
      throw error;
    })().finally(() => {
      refreshPromise = null;
    });
  }
  return refreshPromise;
}

async function requestRaw<T>(path: string, options: ApiRequestOptions = {}): Promise<T> {
  const tokenUsed = getAccessToken();
  let response = await send(path, options, tokenUsed);

  if (response.status === 401 && !NO_REFRESH_PATHS.has(path)) {
    const currentToken = getAccessToken();
    let retryToken: string | null;
    if (currentToken && currentToken !== tokenUsed) {
      retryToken = currentToken;
    } else {
      retryToken = await refreshAccessToken();
    }

    if (!retryToken) {
      authLostHandler?.();
      throw await readError(response);
    }

    response = await send(path, options, retryToken);
    if (response.status === 401) {
      clearAccessToken();
      authLostHandler?.();
      throw await readError(response);
    }
  }

  if (!response.ok) {
    throw await readError(response);
  }

  return (await readJson(response)) as T;
}

export async function apiRequest<T>(
  path: string,
  options: ApiRequestOptions = {},
): Promise<T> {
  const body = await requestRaw<unknown>(path, options);
  if (body && typeof body === 'object' && 'data' in body) {
    return (body as { data: T }).data;
  }
  return body as T;
}

export function apiGet<T>(
  path: string,
  options: Omit<ApiRequestOptions, 'method' | 'body'> = {},
): Promise<T> {
  return apiRequest<T>(path, { ...options, method: 'GET' });
}

/** Fetches a paginated list endpoint and preserves its `{ data, meta }` envelope. */
export async function apiListGet<T>(
  path: string,
  options: Omit<ApiRequestOptions, 'method' | 'body'> = {},
): Promise<ApiListEnvelope<T>> {
  const body = await requestRaw<Partial<ApiListEnvelope<T>>>(path, {
    ...options,
    method: 'GET',
  });
  if (!body || !Array.isArray(body.data) || !body.meta) {
    throw new ApiError(500, 'INTERNAL_ERROR', 'The API returned an invalid list response.');
  }
  return body as ApiListEnvelope<T>;
}

export function apiPost<T>(
  path: string,
  body?: unknown,
  options: Omit<ApiRequestOptions, 'method' | 'body'> = {},
): Promise<T> {
  return apiRequest<T>(path, { ...options, method: 'POST', body });
}

export function apiPatch<T>(
  path: string,
  body?: unknown,
  options: Omit<ApiRequestOptions, 'method' | 'body'> = {},
): Promise<T> {
  return apiRequest<T>(path, { ...options, method: 'PATCH', body });
}

export function apiDelete(
  path: string,
  options: Omit<ApiRequestOptions, 'method' | 'body'> = {},
): Promise<void> {
  return apiRequest<void>(path, { ...options, method: 'DELETE' });
}
