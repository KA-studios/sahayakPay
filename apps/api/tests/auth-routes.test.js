import { describe, it, expect, vi } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { loadEnv } from '../src/config/env.js';
import {
  hashPassword,
  hashRefreshToken,
  signAccessToken,
} from '../src/modules/auth/tokens.js';
import { parseCookies, REFRESH_COOKIE_NAME } from '../src/modules/auth/cookies.js';

function createTestEnv(overrides = {}) {
  return loadEnv({
    NODE_ENV: 'test',
    JWT_ACCESS_SECRET: 'test-secret-with-at-least-32-chars',
    ...overrides,
  });
}

describe('Cookie parser helper', () => {
  it('parses Cookie headers safely including URL-encoded values', () => {
    expect(parseCookies(undefined)).toEqual({});
    expect(parseCookies('foo=bar; sahayakpay_refresh_token=abc%2B123%3D; invalid')).toEqual({
      foo: 'bar',
      sahayakpay_refresh_token: 'abc+123=',
    });
  });
});

describe('Auth Routes, HttpOnly Cookies & Active Account Checks', () => {
  it('sets HttpOnly refresh cookie on register and assigns USER role', async () => {
    const env = createTestEnv();
    const queries = [];
    const sequelize = {
      transaction: vi.fn(async (fn) => fn({ id: 'tx-1' })),
      query: vi.fn(async (sql) => {
        queries.push(sql);
        if (sql.includes('SELECT id FROM users WHERE email')) return [[]];
        if (sql.includes('INSERT INTO users')) return [[{ id: 'u-1', email: 'ramesh@example.com' }]];
        if (sql.includes('INSERT INTO wallets')) return [[{ id: 'w-1' }]];
        if (sql.includes('INSERT INTO financial_accounts')) return [[{ id: 'fa-1' }]];
        if (sql.includes('INSERT INTO ledger_accounts')) return [[{ id: 'la-1' }]];
        if (sql.includes('INSERT INTO user_sessions')) return [[{ id: 's-1' }]];
        return [[]];
      }),
    };

    const app = createApp({ env, sequelize });
    const res = await request(app).post('/api/v1/auth/register').send({
      email: '  Ramesh@Example.com ',
      password: 'RameshStrongPassword!2026',
      fullName: ' Ramesh Kumar ',
      preferredLanguage: 'hi-IN',
      adaptiveMode: 'MERCHANT',
    });

    expect(res.status).toBe(201);
    expect(res.body.data.user).toEqual({
      id: 'u-1',
      email: 'ramesh@example.com',
      fullName: 'Ramesh Kumar',
      preferredLanguage: 'hi-IN',
      adaptiveMode: 'MERCHANT',
    });
    const setCookie = res.headers['set-cookie']?.[0] || '';
    expect(setCookie).toContain(`${REFRESH_COOKIE_NAME}=`);
    expect(setCookie).toContain('HttpOnly');
    expect(setCookie).toContain('SameSite=Lax');
    expect(setCookie).toContain('Path=/api/v1/auth');
    expect(queries.some((sql) => sql.includes('INSERT INTO user_roles'))).toBe(true);
  });

  it('returns user profile and sets cookie on login, and rejects inactive accounts with 403', async () => {
    const env = createTestEnv();
    const passwordHash = await hashPassword('RameshStrongPassword!2026');

    const activeSequelize = {
      query: vi.fn(async (sql) => {
        if (sql.includes('FROM users u')) {
          return [[{
            id: 'u-1',
            email: 'ramesh@example.com',
            password_hash: passwordHash,
            status: 'ACTIVE',
            full_name: 'Ramesh Kumar',
            preferred_language: 'en-IN',
            adaptive_mode: 'WORKER',
          }]];
        }
        if (sql.includes('INSERT INTO user_sessions')) {
          return [[{ id: 's-login-1' }]];
        }
        return [[]];
      }),
    };

    const app = createApp({ env, sequelize: activeSequelize });
    const okRes = await request(app).post('/api/v1/auth/login').send({
      email: 'ramesh@example.com',
      password: 'RameshStrongPassword!2026',
    });
    expect(okRes.status).toBe(200);
    expect(okRes.body.data.user).toEqual({
      id: 'u-1',
      email: 'ramesh@example.com',
      fullName: 'Ramesh Kumar',
      preferredLanguage: 'en-IN',
      adaptiveMode: 'WORKER',
    });
    expect(okRes.headers['set-cookie']?.[0]).toContain(`${REFRESH_COOKIE_NAME}=`);

    const suspendedSequelize = {
      query: vi.fn(async () => [[{
        id: 'u-2',
        email: 'suspended@example.com',
        password_hash: passwordHash,
        status: 'SUSPENDED',
        full_name: 'Suspended User',
        preferred_language: 'hi-IN',
        adaptive_mode: 'STANDARD',
      }]]),
    };

    const suspendedApp = createApp({ env, sequelize: suspendedSequelize });
    const blockedRes = await request(suspendedApp).post('/api/v1/auth/login').send({
      email: 'suspended@example.com',
      password: 'RameshStrongPassword!2026',
    });
    expect(blockedRes.status).toBe(403);
    expect(blockedRes.body.error.code).toBe('ACCOUNT_INACTIVE');
  });

  it('refreshes session from HttpOnly cookie when body is empty and clears cookie on invalid refresh or logout', async () => {
    const env = createTestEnv();
    const initialRefresh = 'r'.repeat(64);
    const initialHash = hashRefreshToken(initialRefresh);

    const sequelize = {
      transaction: vi.fn(async (fn) => fn({ id: 'tx-ref' })),
      query: vi.fn(async (sql, opts) => {
        if (sql.includes('FROM user_sessions s') && sql.includes('FOR UPDATE OF s')) {
          if (opts?.replacements?.tokenHash !== initialHash) {
            return [[]];
          }
          return [[{
            id: 's-1',
            user_id: 'u-1',
            family_id: 'fam-1',
            rotated_at: null,
            revoked_at: null,
            expires_at: new Date(Date.now() + 60_000).toISOString(),
            email: 'ramesh@example.com',
            user_status: 'ACTIVE',
            full_name: 'Ramesh Kumar',
            preferred_language: 'hi-IN',
            adaptive_mode: 'STANDARD',
          }]];
        }
        if (sql.includes('INSERT INTO user_sessions')) {
          return [[{ id: 's-2' }]];
        }
        if (sql.includes('SELECT s.id FROM user_sessions s')) {
          return [[{ id: 's-2' }]];
        }
        return [[]];
      }),
    };

    const app = createApp({ env, sequelize });

    const refreshOk = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Cookie', `${REFRESH_COOKIE_NAME}=${initialRefresh}`)
      .send({});

    expect(refreshOk.status).toBe(200);
    expect(refreshOk.body.data.accessToken).toBeTruthy();
    expect(refreshOk.body.data.user.fullName).toBe('Ramesh Kumar');
    const rotatedCookie = refreshOk.headers['set-cookie']?.[0] || '';
    expect(rotatedCookie).toContain(`${REFRESH_COOKIE_NAME}=`);
    expect(rotatedCookie).not.toContain(initialRefresh);

    const refreshBad = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Cookie', `${REFRESH_COOKIE_NAME}=invalid-token`)
      .send({});

    expect(refreshBad.status).toBe(401);
    expect(refreshBad.body.error.code).toBe('INVALID_REFRESH_TOKEN');
    expect(refreshBad.headers['set-cookie']?.[0]).toContain(`${REFRESH_COOKIE_NAME}=;`);

    const accessToken = signAccessToken({ userId: 'u-1', sessionId: 's-2' }, env);
    const logoutRes = await request(app)
      .post('/api/v1/auth/logout')
      .set('Authorization', `bearer ${accessToken}`);

    expect(logoutRes.status).toBe(200);
    expect(logoutRes.body.data.loggedOut).toBe(true);
    expect(logoutRes.headers['set-cookie']?.[0]).toContain(`${REFRESH_COOKIE_NAME}=;`);
  });

  it('falls back immediately to PostgreSQL when Redis client is disconnected', async () => {
    const env = createTestEnv();
    const disconnectedRedis = {
      status: 'reconnecting',
      get: vi.fn(async () => {
        throw new Error('Should not be called while disconnected');
      }),
      set: vi.fn(async () => {
        throw new Error('Should not be called while disconnected');
      }),
    };
    const sequelize = {
      query: vi.fn(async (sql) => {
        if (sql.includes('FROM user_sessions s')) {
          return [[{ id: 's-1' }]];
        }
        if (sql.includes('FROM users u')) {
          return [[{
            id: 'u-1',
            email: 'ramesh@example.com',
            status: 'ACTIVE',
            full_name: 'Ramesh Kumar',
            preferred_language: 'hi-IN',
            adaptive_mode: 'STANDARD',
          }]];
        }
        return [[]];
      }),
    };

    const app = createApp({ env, sequelize, redis: disconnectedRedis });
    const token = signAccessToken({ userId: 'u-1', sessionId: 's-1' }, env);
    const res = await request(app)
      .get('/api/v1/users/me')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.data.email).toBe('ramesh@example.com');
    expect(disconnectedRedis.get).not.toHaveBeenCalled();
    expect(disconnectedRedis.set).not.toHaveBeenCalled();
  });
});
