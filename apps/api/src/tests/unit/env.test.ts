import { describe, expect, it } from 'vitest';
import { loadEnv } from '../../config/env.js';

describe('env config', () => {
  it('applies safe defaults in test env', () => {
    const parsed = loadEnv({ NODE_ENV: 'test' });
    expect(parsed.PORT).toBe(4000);
    expect(parsed.BASE_DOMAIN).toBe('lvh.me');
    expect(parsed.MASTER_DB_NAME).toBe('tenantos_master');
    expect(parsed.TRUST_PROXY).toBe(false);
    expect(parsed.MAX_TENANT_CONNECTIONS).toBe(20);
    expect(parsed.TENANT_IDLE_TTL_MS).toBe(600_000);
    expect(parsed.ACCESS_TOKEN_TTL).toBe('15m');
    expect(parsed.REFRESH_TOKEN_TTL_DAYS).toBe(7);
  });

  it('validates token TTL config', () => {
    expect(loadEnv({ NODE_ENV: 'test', ACCESS_TOKEN_TTL: '1h' }).ACCESS_TOKEN_TTL).toBe('1h');
    expect(loadEnv({ NODE_ENV: 'test', REFRESH_TOKEN_TTL_DAYS: '30' }).REFRESH_TOKEN_TTL_DAYS).toBe(
      30,
    );
    expect(() => loadEnv({ NODE_ENV: 'test', ACCESS_TOKEN_TTL: '0m' })).toThrow();
    expect(() => loadEnv({ NODE_ENV: 'test', ACCESS_TOKEN_TTL: 'fifteen' })).toThrow();
    expect(() => loadEnv({ NODE_ENV: 'test', REFRESH_TOKEN_TTL_DAYS: '0' })).toThrow();
  });

  it('rejects invalid pool limits', () => {
    expect(() => loadEnv({ NODE_ENV: 'test', MAX_TENANT_CONNECTIONS: '0' })).toThrow();
    expect(() => loadEnv({ NODE_ENV: 'test', TENANT_IDLE_TTL_MS: '0' })).toThrow();
    expect(loadEnv({ NODE_ENV: 'test', MAX_TENANT_CONNECTIONS: '5' }).MAX_TENANT_CONNECTIONS).toBe(5);
  });

  it('requires MONGODB_URI and JWT_ACCESS_SECRET outside test', () => {
    expect(() => loadEnv({ NODE_ENV: 'production' })).toThrow(/MONGODB_URI/);
    expect(() =>
      loadEnv({ NODE_ENV: 'development', MONGODB_URI: 'mongodb://127.0.0.1:27017/tenantos' }),
    ).toThrow(/JWT_ACCESS_SECRET/);
    expect(() =>
      loadEnv({ NODE_ENV: 'production', MONGODB_URI: 'mongodb://db/x', JWT_ACCESS_SECRET: 'a'.repeat(64) }),
    ).not.toThrow();
  });

  it('rejects too-short JWT secrets and parses TRUST_PROXY', () => {
    expect(() => loadEnv({ NODE_ENV: 'test', JWT_ACCESS_SECRET: 'short' })).toThrow();
    expect(loadEnv({ NODE_ENV: 'test', TRUST_PROXY: 'true' }).TRUST_PROXY).toBe(true);
    expect(loadEnv({ NODE_ENV: 'test', TRUST_PROXY: 'false' }).TRUST_PROXY).toBe(false);
  });
});
