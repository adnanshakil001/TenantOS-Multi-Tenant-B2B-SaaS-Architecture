import { describe, expect, it } from 'vitest';
import { hasPermission } from './permissions.js';

describe('hasPermission', () => {
  it('matches exact, resource wildcard, and global wildcard', () => {
    expect(hasPermission(['project:read'], 'project:read')).toBe(true);
    expect(hasPermission(['project:read'], 'project:delete')).toBe(false);
    expect(hasPermission(['project:*'], 'project:delete')).toBe(true);
    expect(hasPermission(['project:*'], 'billing:read')).toBe(false);
    expect(hasPermission(['*:*'], 'billing:manage')).toBe(true);
  });
});
