import crypto from 'node:crypto';
import { errorResponse } from '@sahayakpay/contracts';

const HEALTH_PATHS = new Set(['/healthz', '/readyz']);

function constantTimeEquals(a, b) {
  const hashA = crypto.createHash('sha256').update(a).digest();
  const hashB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

/**
 * Enforces the Cloudflare-to-Render X-Origin-Verify shared secret header in production.
 * Health probes (/healthz, /readyz) and non-production local development bypass this check.
 * In production, missing X_ORIGIN_VERIFY fails closed.
 *
 * @param {{ env: { NODE_ENV?: string, X_ORIGIN_VERIFY?: string } }} deps
 * @returns {import('express').RequestHandler}
 */
export function createOriginVerifyMiddleware({ env }) {
  const expectedSecret = env?.X_ORIGIN_VERIFY;
  const isProd = env?.NODE_ENV === 'production';

  return function originVerify(req, res, next) {
    if (HEALTH_PATHS.has(req.path) || !isProd) {
      return next();
    }

    if (!expectedSecret) {
      return res
        .status(503)
        .json(errorResponse('ORIGIN_NOT_CONFIGURED', 'Origin verification is not configured', null, req.requestId));
    }

    const provided = req.headers['x-origin-verify'];
    if (typeof provided !== 'string' || !provided || !constantTimeEquals(provided, expectedSecret)) {
      return res
        .status(403)
        .json(errorResponse('ORIGIN_FORBIDDEN', 'Invalid or missing origin verification header', null, req.requestId));
    }

    return next();
  };
}
