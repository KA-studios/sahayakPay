import { describe, it, expect, vi } from 'vitest';
import { createOriginVerifyMiddleware } from '../src/middleware/originVerify.js';
import { createRateLimiter } from '../src/middleware/rateLimit.js';

function createMockRes() {
  const res = {
    statusCode: 200,
    body: null,
    headers: {},
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
    setHeader(key, value) {
      this.headers[key] = value;
      return this;
    },
    getHeader(key) {
      return this.headers[key];
    },
  };
  return res;
}

describe('X-Origin-Verify Middleware', () => {
  it('allows /healthz and /readyz without header even in production', () => {
    const middleware = createOriginVerifyMiddleware({
      env: { NODE_ENV: 'production', X_ORIGIN_VERIFY: 'super-secret' },
    });

    for (const path of ['/healthz', '/readyz']) {
      const next = vi.fn();
      const res = createMockRes();
      middleware({ path, headers: {}, requestId: 'req-1' }, res, next);
      expect(next).toHaveBeenCalledTimes(1);
    }
  });

  it('allows requests in development even when X_ORIGIN_VERIFY is set or unset', () => {
    for (const env of [
      { NODE_ENV: 'development' },
      { NODE_ENV: 'development', X_ORIGIN_VERIFY: 'super-secret' },
    ]) {
      const middleware = createOriginVerifyMiddleware({ env });
      const next = vi.fn();
      const res = createMockRes();
      middleware({ path: '/api/v1/wallet', headers: {}, requestId: 'req-2' }, res, next);
      expect(next).toHaveBeenCalledTimes(1);
    }
  });

  it('fails closed (503) in production when X_ORIGIN_VERIFY is unset', () => {
    const middleware = createOriginVerifyMiddleware({
      env: { NODE_ENV: 'production' },
    });
    const next = vi.fn();
    const res = createMockRes();
    middleware({ path: '/api/v1/wallet', headers: {}, requestId: 'req-3' }, res, next);
    expect(next).not.toHaveBeenCalled();
    expect(res.statusCode).toBe(503);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe('ORIGIN_NOT_CONFIGURED');
  });

  it('rejects missing or mismatched X-Origin-Verify header with 403', () => {
    const middleware = createOriginVerifyMiddleware({
      env: { NODE_ENV: 'production', X_ORIGIN_VERIFY: 'expected-secret' },
    });

    const missingNext = vi.fn();
    const missingRes = createMockRes();
    middleware({ path: '/api/v1/wallet', headers: {}, requestId: 'req-4' }, missingRes, missingNext);
    expect(missingNext).not.toHaveBeenCalled();
    expect(missingRes.statusCode).toBe(403);
    expect(missingRes.body.error.code).toBe('ORIGIN_FORBIDDEN');

    const badNext = vi.fn();
    const badRes = createMockRes();
    middleware(
      { path: '/api/v1/wallet', headers: { 'x-origin-verify': 'wrong-secret' }, requestId: 'req-5' },
      badRes,
      badNext
    );
    expect(badNext).not.toHaveBeenCalled();
    expect(badRes.statusCode).toBe(403);
    expect(badRes.body.error.code).toBe('ORIGIN_FORBIDDEN');
  });

  it('allows requests with matching X-Origin-Verify header', () => {
    const middleware = createOriginVerifyMiddleware({
      env: { NODE_ENV: 'production', X_ORIGIN_VERIFY: 'expected-secret' },
    });
    const next = vi.fn();
    const res = createMockRes();
    middleware(
      { path: '/api/v1/wallet', headers: { 'x-origin-verify': 'expected-secret' }, requestId: 'req-6' },
      res,
      next
    );
    expect(next).toHaveBeenCalledTimes(1);
  });
});

describe('Rate Limiter Middleware', () => {
  it('returns standard 429 errorResponse when limit is exceeded', async () => {
    const limiter = createRateLimiter({
      windowMs: 60_000,
      limit: 2,
      message: 'Rate limit hit',
    });

    const makeReq = () => ({
      ip: '203.0.113.10',
      headers: {},
      app: { get: () => false },
      requestId: 'req-rl',
    });

    const next1 = vi.fn();
    await limiter(makeReq(), createMockRes(), next1);
    expect(next1).toHaveBeenCalledTimes(1);

    const next2 = vi.fn();
    await limiter(makeReq(), createMockRes(), next2);
    expect(next2).toHaveBeenCalledTimes(1);

    const next3 = vi.fn();
    const res3 = createMockRes();
    await limiter(makeReq(), res3, next3);
    expect(next3).not.toHaveBeenCalled();
    expect(res3.statusCode).toBe(429);
    expect(res3.body.success).toBe(false);
    expect(res3.body.error.code).toBe('RATE_LIMITED');
    expect(res3.body.meta.requestId).toBe('req-rl');
  });
});
