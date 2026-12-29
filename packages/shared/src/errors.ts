export const ERROR_CODES = {
  VALIDATION_ERROR: 'VALIDATION_ERROR',
  UNAUTHENTICATED: 'UNAUTHENTICATED',
  INVALID_CREDENTIALS: 'INVALID_CREDENTIALS',
  TENANT_MISMATCH: 'TENANT_MISMATCH',
  SESSION_REVOKED: 'SESSION_REVOKED',
  FORBIDDEN: 'FORBIDDEN',
  FEATURE_DISABLED: 'FEATURE_DISABLED',
  TENANT_NOT_FOUND: 'TENANT_NOT_FOUND',
  TENANT_SUSPENDED: 'TENANT_SUSPENDED',
  SLUG_INVALID: 'SLUG_INVALID',
  SLUG_RESERVED: 'SLUG_RESERVED',
  SLUG_TAKEN: 'SLUG_TAKEN',
  EMAIL_IN_USE: 'EMAIL_IN_USE',
  ALREADY_MEMBER: 'ALREADY_MEMBER',
  INVITE_PENDING: 'INVITE_PENDING',
  INVITE_INVALID: 'INVITE_INVALID',
  LAST_ADMIN_REQUIRED: 'LAST_ADMIN_REQUIRED',
  ROLE_IN_USE: 'ROLE_IN_USE',
  SYSTEM_ROLE_IMMUTABLE: 'SYSTEM_ROLE_IMMUTABLE',
  WILDCARD_NOT_ALLOWED: 'WILDCARD_NOT_ALLOWED',
  NOT_FOUND: 'NOT_FOUND',
  CONFLICT: 'CONFLICT',
  RATE_LIMITED: 'RATE_LIMITED',
  WEBHOOK_DISABLED: 'WEBHOOK_DISABLED',
  INTERNAL_ERROR: 'INTERNAL_ERROR',
} as const;

export type ErrorCode = (typeof ERROR_CODES)[keyof typeof ERROR_CODES];

export interface ApiErrorDetail {
  field?: string;
  message: string;
  /** Set on FORBIDDEN responses to expose the missing `<resource>:<action>` permission. */
  required?: string;
}

export interface ApiErrorEnvelope {
  error: {
    code: ErrorCode;
    message: string;
    requestId: string;
    details?: ApiErrorDetail[];
  };
}

export interface ApiSuccessEnvelope<T> {
  data: T;
}

export interface ApiListMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface ApiListEnvelope<T> {
  data: T[];
  meta: ApiListMeta;
}
