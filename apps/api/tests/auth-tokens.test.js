import { describe, it, expect } from 'vitest';
import {
  generateOpaqueRefreshToken,
  hashPassword,
  hashRefreshToken,
  signAccessToken,
  verifyAccessToken,
  verifyPassword,
} from '../src/modules/auth/tokens.js';
import { loadEnv } from '../src/config/env.js';

describe('Auth Token & Password Hashing', () => {
  const env = loadEnv({ NODE_ENV: 'test', JWT_ACCESS_SECRET: 'test-secret-with-at-least-32-chars' });

  it('hashes and verifies passwords with Argon2id', async () => {
    const hash = await hashPassword('SahayakPay!2026Strong');
    expect(hash.startsWith('$argon2id$')).toBe(true);
    expect(await verifyPassword(hash, 'SahayakPay!2026Strong')).toBe(true);
    expect(await verifyPassword(hash, 'wrong-password')).toBe(false);
  });

  it('signs and verifies HS256 access tokens with iss, aud, sub, sid, jti', () => {
    const token = signAccessToken({ userId: 'u-1', sessionId: 's-1' }, env);
    const claims = verifyAccessToken(token, env);
    expect(claims.sub).toBe('u-1');
    expect(claims.sid).toBe('s-1');
    expect(claims.iss).toBe('sahayakpay-api');
    expect(claims.aud).toBe('sahayakpay-client');
    expect(claims.jti).toBeTruthy();
  });

  it('generates 48-byte opaque refresh tokens and deterministic SHA-256 hashes', () => {
    const raw = generateOpaqueRefreshToken();
    const h1 = hashRefreshToken(raw);
    const h2 = hashRefreshToken(raw);
    expect(raw.length).toBeGreaterThanOrEqual(64);
    expect(h1).toHaveLength(64);
    expect(h1).toBe(h2);
  });
});
