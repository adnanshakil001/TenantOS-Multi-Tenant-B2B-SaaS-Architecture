import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import { describe, expect, it } from 'vitest';
import { getJwtSecret, parseDurationSeconds } from '../../config/env.js';
import {
  ACCESS_TOKEN_AUDIENCE,
  ACCESS_TOKEN_ISSUER,
  generateRefreshToken,
  hashToken,
  signAccessToken,
  verifyAccessToken,
} from '../../lib/tokens.js';

const PAYLOAD = {
  sub: '64b7a1f2c3d4e5f6a7b8c9d0',
  tid: '64b7a1f2c3d4e5f6a7b8c9d1',
  tslug: 'northwind',
  tv: 1,
};

describe('token helpers', () => {
  it('hashes tokens deterministically with SHA-256', () => {
    expect(hashToken('abc')).toBe(crypto.createHash('sha256').update('abc').digest('hex'));
    expect(hashToken('abc')).toBe(hashToken('abc'));
    expect(hashToken('abc')).not.toBe(hashToken('abd'));
  });

  it('generates opaque 32-byte base64url refresh tokens with matching hash', () => {
    const first = generateRefreshToken();
    const second = generateRefreshToken();
    expect(first.raw).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(first.raw).not.toBe(second.raw);
    expect(first.hash).toBe(hashToken(first.raw));
  });

  it('signs and verifies access tokens with HS256 issuer and audience', () => {
    const token = signAccessToken(PAYLOAD);
    const claims = verifyAccessToken(token);
    expect(claims).toMatchObject({
      ...PAYLOAD,
      iss: ACCESS_TOKEN_ISSUER,
      aud: ACCESS_TOKEN_AUDIENCE,
    });
    expect(claims!.exp - claims!.iat).toBe(parseDurationSeconds('15m'));
  });

  it('rejects expired, tampered, or wrongly signed tokens', () => {
    const secret = getJwtSecret();

    const expired = jwt.sign(PAYLOAD, secret, {
      algorithm: 'HS256',
      expiresIn: -10,
      issuer: ACCESS_TOKEN_ISSUER,
      audience: ACCESS_TOKEN_AUDIENCE,
    });
    expect(verifyAccessToken(expired)).toBeNull();

    const valid = signAccessToken(PAYLOAD);
    expect(verifyAccessToken(`${valid}tampered`)).toBeNull();

    const wrongSecret = jwt.sign(PAYLOAD, 'another-secret-that-is-at-least-32-chars', {
      algorithm: 'HS256',
      expiresIn: 60,
      issuer: ACCESS_TOKEN_ISSUER,
      audience: ACCESS_TOKEN_AUDIENCE,
    });
    expect(verifyAccessToken(wrongSecret)).toBeNull();

    const wrongIssuer = jwt.sign(PAYLOAD, secret, {
      algorithm: 'HS256',
      expiresIn: 60,
      issuer: 'someone-else',
      audience: ACCESS_TOKEN_AUDIENCE,
    });
    expect(verifyAccessToken(wrongIssuer)).toBeNull();

    const wrongAudience = jwt.sign(PAYLOAD, secret, {
      algorithm: 'HS256',
      expiresIn: 60,
      issuer: ACCESS_TOKEN_ISSUER,
      audience: 'other-api',
    });
    expect(verifyAccessToken(wrongAudience)).toBeNull();

    const wrongAlgorithm = jwt.sign(PAYLOAD, secret, {
      algorithm: 'HS384',
      expiresIn: 60,
      issuer: ACCESS_TOKEN_ISSUER,
      audience: ACCESS_TOKEN_AUDIENCE,
    });
    expect(verifyAccessToken(wrongAlgorithm)).toBeNull();
  });

  it('parses durations and refuses missing secrets outside test', () => {
    expect(parseDurationSeconds('15m')).toBe(900);
    expect(parseDurationSeconds('1h')).toBe(3600);
    expect(parseDurationSeconds('7d')).toBe(604_800);
    expect(() => parseDurationSeconds('0m')).toThrow();
    expect(() => parseDurationSeconds('abc')).toThrow();
    expect(getJwtSecret({ NODE_ENV: 'test' }).length).toBeGreaterThanOrEqual(32);
    expect(() => getJwtSecret({ NODE_ENV: 'production' })).toThrow(/JWT_ACCESS_SECRET/);
  });
});
