import rateLimit from 'express-rate-limit';
import { errorResponse } from '@sahayakpay/contracts';

/**
 * Creates a standardized JSON rate-limiter middleware using express-rate-limit.
 *
 * @param {{
 *   windowMs?: number,
 *   limit?: number,
 *   message?: string,
 *   skip?: (req: import('express').Request) => boolean,
 * }} [options]
 * @returns {import('express').RequestHandler}
 */
export function createRateLimiter({
  windowMs = 15 * 60 * 1000,
  limit = 300,
  message = 'Too many requests, please try again later',
  skip,
} = {}) {
  return rateLimit({
    windowMs,
    limit,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    skip,
    handler: (req, res) => {
      res.status(429).json(errorResponse('RATE_LIMITED', message, null, req.requestId));
    },
  });
}

/**
 * Creates API-wide and auth-specific rate limiters.
 * Disabled automatically in test environments unless `forceEnable` is true.
 *
 * @param {{ env: { NODE_ENV?: string }, forceEnable?: boolean }} deps
 */
export function createRateLimiters({ env, forceEnable = false }) {
  const skip = forceEnable ? undefined : () => env?.NODE_ENV === 'test';

  const apiLimiter = createRateLimiter({
    windowMs: 15 * 60 * 1000,
    limit: 300,
    message: 'Too many API requests, please try again later',
    skip,
  });

  const authLimiter = createRateLimiter({
    windowMs: 15 * 60 * 1000,
    limit: 20,
    message: 'Too many authentication attempts, please try again later',
    skip,
  });

  return { apiLimiter, authLimiter };
}
