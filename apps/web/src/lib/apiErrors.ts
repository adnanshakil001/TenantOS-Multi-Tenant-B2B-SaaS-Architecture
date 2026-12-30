import { ApiError } from './apiClient';

export function getApiErrorMessage(error: unknown, fallback: string): string {
  if (!(error instanceof ApiError)) return fallback;
  if (error.status === 0 || error.code === 'NETWORK_ERROR') {
    return 'Could not reach the TenantOS API. Check your connection and try again.';
  }
  if (error.status >= 500) {
    return 'The TenantOS API is temporarily unavailable. Try again in a moment.';
  }
  return error.message || fallback;
}

export function collectFieldErrors(error: unknown): Record<string, string> {
  const fields: Record<string, string> = {};
  if (!(error instanceof ApiError) || !Array.isArray(error.details)) return fields;
  for (const detail of error.details) {
    if (detail.field && !fields[detail.field]) {
      fields[detail.field] = detail.message;
    }
  }
  return fields;
}
