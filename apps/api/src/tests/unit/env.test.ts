import { describe, expect, it } from 'vitest';
import { loadEnv } from '../../config/env.js';

describe('env config', () => {
  it('applies safe defaults for P0 scaffold', () => {
    const parsed = loadEnv({});
    expect(parsed.PORT).toBe(4000);
    expect(parsed.BASE_DOMAIN).toBe('lvh.me');
    expect(parsed.MASTER_DB_NAME).toBe('tenantos_master');
  });

  it('rejects too-short JWT secrets', () => {
    expect(() => loadEnv({ JWT_ACCESS_SECRET: 'short' })).toThrow();
  });
});
