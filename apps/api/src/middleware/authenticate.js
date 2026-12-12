import { errorResponse } from '@sahayakpay/contracts';
import { verifyAccessToken } from '../modules/auth/tokens.js';

function isRedisReady(redis) {
  return Boolean(redis) && (redis.status === undefined || redis.status === 'ready');
}

export function createAuthenticateMiddleware({ env, sequelize, redis }) {
  return async function authenticate(req, res, next) {
    const authHeader = req.headers.authorization || '';
    const match = typeof authHeader === 'string' ? authHeader.match(/^Bearer\s+(.+)$/i) : null;
    const token = match ? match[1].trim() : null;

    if (!token) {
      return res.status(401).json(errorResponse('UNAUTHORIZED', 'Missing bearer token', null, req.requestId));
    }

    let claims;
    try {
      claims = verifyAccessToken(token, env);
    } catch {
      return res.status(401).json(errorResponse('UNAUTHORIZED', 'Invalid or expired access token', null, req.requestId));
    }

    const sessionId = claims.sid;
    const userId = claims.sub;
    if (!sessionId || !userId) {
      return res.status(401).json(errorResponse('UNAUTHORIZED', 'Malformed token claims', null, req.requestId));
    }

    // Check active session revocation state via Redis first, falling back to PostgreSQL.
    const cacheKey = `session:active:${sessionId}`;
    let isActive = null;

    if (isRedisReady(redis)) {
      try {
        const cached = await redis.get(cacheKey);
        if (cached === '1') isActive = true;
        if (cached === '0') isActive = false;
      } catch {
        // Fall through to DB check if Redis is temporarily unreachable
      }
    }

    if (isActive === null) {
      try {
        const [rows] = await sequelize.query(
          `SELECT s.id FROM user_sessions s
           JOIN users u ON u.id = s.user_id
           WHERE s.id = :sessionId AND s.user_id = :userId
             AND u.status = 'ACTIVE'
             AND s.revoked_at IS NULL AND s.rotated_at IS NULL AND s.expires_at > NOW()`,
          { replacements: { sessionId, userId } }
        );
        isActive = rows.length > 0;
      } catch (err) {
        return next(err);
      }
      if (isRedisReady(redis)) {
        try {
          await redis.set(cacheKey, isActive ? '1' : '0', 'EX', 300);
        } catch {
          // Ignore cache write errors
        }
      }
    }

    if (!isActive) {
      return res.status(401).json(errorResponse('SESSION_REVOKED', 'Session is no longer active', null, req.requestId));
    }

    req.auth = { userId, sessionId };
    return next();
  };
}
