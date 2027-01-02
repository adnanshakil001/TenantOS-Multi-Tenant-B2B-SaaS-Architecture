import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import { env, getJwtSecret, parseDurationSeconds } from '../config/env.js';

export const ACCESS_TOKEN_ISSUER = 'tenantos';
export const ACCESS_TOKEN_AUDIENCE = 'tenantos-api';

export interface AccessTokenPayload {
  sub: string;
  tid: string;
  tslug: string;
  tv: number;
}

export interface VerifiedAccessToken extends AccessTokenPayload {
  iat: number;
  exp: number;
  iss: string;
  aud: string;
}

export interface SignAccessTokenOverrides {
  expiresInSeconds?: number;
  secret?: string;
  issuer?: string;
  audience?: string;
}

export function hashToken(raw: string): string {
  return crypto.createHash('sha256').update(raw).digest('hex');
}

export function generateRefreshToken(): { raw: string; hash: string } {
  const raw = crypto.randomBytes(32).toString('base64url');
  return { raw, hash: hashToken(raw) };
}

/** Invite links carry 32 random bytes (base64url, 43 chars) and are stored only as SHA-256. */
export function generateInviteToken(): { raw: string; hash: string } {
  const raw = crypto.randomBytes(32).toString('base64url');
  return { raw, hash: hashToken(raw) };
}

export function getAccessTokenTtlSeconds(): number {
  return parseDurationSeconds(env.ACCESS_TOKEN_TTL);
}

export function getRefreshTokenTtlMs(): number {
  return env.REFRESH_TOKEN_TTL_DAYS * 86_400_000;
}

export function signAccessToken(
  payload: AccessTokenPayload,
  overrides: SignAccessTokenOverrides = {},
): string {
  return jwt.sign(payload, overrides.secret ?? getJwtSecret(), {
    algorithm: 'HS256',
    expiresIn: overrides.expiresInSeconds ?? getAccessTokenTtlSeconds(),
    issuer: overrides.issuer ?? ACCESS_TOKEN_ISSUER,
    audience: overrides.audience ?? ACCESS_TOKEN_AUDIENCE,
  });
}

export function verifyAccessToken(token: string): VerifiedAccessToken | null {
  try {
    const decoded = jwt.verify(token, getJwtSecret(), {
      algorithms: ['HS256'],
      issuer: ACCESS_TOKEN_ISSUER,
      audience: ACCESS_TOKEN_AUDIENCE,
    });
    if (typeof decoded !== 'object' || decoded === null) return null;

    const claims = decoded as Record<string, unknown>;
    if (
      typeof claims.sub !== 'string' ||
      typeof claims.tid !== 'string' ||
      typeof claims.tslug !== 'string' ||
      typeof claims.tv !== 'number' ||
      typeof claims.iat !== 'number' ||
      typeof claims.exp !== 'number' ||
      typeof claims.iss !== 'string' ||
      typeof claims.aud !== 'string'
    ) {
      return null;
    }

    return {
      sub: claims.sub,
      tid: claims.tid,
      tslug: claims.tslug,
      tv: claims.tv,
      iat: claims.iat,
      exp: claims.exp,
      iss: claims.iss,
      aud: claims.aud,
    };
  } catch {
    return null;
  }
}
