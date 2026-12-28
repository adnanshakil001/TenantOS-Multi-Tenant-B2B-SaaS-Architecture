import { describe, expect, it } from 'vitest';
import { createApp } from '../../app.js';
import type { AppEnv } from '../../config/env.js';

function testEnv(overrides: Partial<AppEnv> = {}): AppEnv {
  return {
    NODE_ENV: 'test',
    PORT: 4000,
    BASE_DOMAIN: 'lvh.me',
    MASTER_DB_NAME: 'tenantos_master_test',
    LOG_LEVEL: 'silent',
    ACCESS_TOKEN_TTL: '15m',
    REFRESH_TOKEN_TTL_DAYS: 7,
    TRUST_PROXY: false,
    MAX_TENANT_CONNECTIONS: 20,
    TENANT_IDLE_TTL_MS: 600_000,
    ...overrides,
  };
}

describe('createApp', () => {
  it('does not trust proxy headers by default', () => {
    expect(createApp(testEnv()).get('trust proxy')).toBe(false);
  });

  it('trusts one proxy hop when TRUST_PROXY is enabled', () => {
    expect(createApp(testEnv({ TRUST_PROXY: true })).get('trust proxy')).toBe(1);
  });
});
