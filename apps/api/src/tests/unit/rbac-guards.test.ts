import type { NextFunction, Request, Response } from 'express';
import { describe, expect, it, vi } from 'vitest';
import { AppError } from '../../lib/errors.js';
import { authorize } from '../../middleware/authorize.js';
import { requireFlag } from '../../middleware/requireFlag.js';

function runMiddleware(
  middleware: (req: Request, res: Response, next: NextFunction) => void,
  req: Partial<Request>,
): ReturnType<typeof vi.fn> {
  const next = vi.fn();
  middleware(req as Request, {} as Response, next as unknown as NextFunction);
  return next;
}

describe('authorize(permission)', () => {
  it('rejects unauthenticated requests with 401', () => {
    const next = runMiddleware(authorize('project:read'), {});
    const err = next.mock.calls[0]![0] as AppError;
    expect(err).toBeInstanceOf(AppError);
    expect(err.statusCode).toBe(401);
    expect(err.code).toBe('UNAUTHENTICATED');
  });

  it('denies missing permissions with 403 FORBIDDEN and details.required', () => {
    const next = runMiddleware(authorize('project:create'), {
      auth: {
        userId: 'u1',
        memberId: 'm1',
        member: { email: 'viewer@northwind.test' } as never,
        roles: [],
        permissions: ['project:read', 'task:read'],
      },
    });
    const err = next.mock.calls[0]![0] as AppError;
    expect(err.statusCode).toBe(403);
    expect(err.code).toBe('FORBIDDEN');
    expect(err.message).toBe('You do not have permission to do that.');
    expect(err.details?.[0]).toMatchObject({
      field: 'required',
      message: 'project:create',
      required: 'project:create',
    });
  });

  it('allows exact, resource-wildcard, and full-admin grants', () => {
    const makeReq = (permissions: string[]) =>
      ({
        auth: {
          userId: 'u1',
          memberId: 'm1',
          member: {} as never,
          roles: [],
          permissions,
        },
      }) as Partial<Request>;

    for (const [permissions, required] of [
      [['task:update'], 'task:update'],
      [['project:*'], 'project:delete'],
      [['*:*'], 'billing:manage'],
    ] as const) {
      const next = runMiddleware(authorize(required), makeReq([...permissions]));
      expect(next).toHaveBeenCalledWith();
      expect(next).toHaveBeenCalledTimes(1);
    }
  });
});

describe('requireFlag(flag)', () => {
  it('allows the route when the tenant flag is enabled', () => {
    const req = {
      tenant: { featureFlags: { tasks: true, auditLog: true, customBranding: true } },
    } as Partial<Request>;
    const next = runMiddleware(requireFlag('tasks'), req);
    expect(next).toHaveBeenCalledWith();
  });

  it('blocks with 403 FEATURE_DISABLED when the flag is off', () => {
    const req = {
      tenant: { featureFlags: { tasks: false, auditLog: true, customBranding: true } },
    } as Partial<Request>;
    const next = runMiddleware(requireFlag('tasks'), req);
    const err = next.mock.calls[0]![0] as AppError;
    expect(err.statusCode).toBe(403);
    expect(err.code).toBe('FEATURE_DISABLED');
    expect(next.mock.calls[0]![0]).toBeInstanceOf(AppError);
  });

  it('returns 404 when no tenant is present', () => {
    const next = runMiddleware(requireFlag('tasks'), {});
    const err = next.mock.calls[0]![0] as AppError;
    expect(err.statusCode).toBe(404);
    expect(err.code).toBe('TENANT_NOT_FOUND');
  });
});
