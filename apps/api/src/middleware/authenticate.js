import { errorResponse } from '@sahayakpay/contracts';
import { verifyAccessToken } from '../modules/auth/tokens.js';

export function createAuthenticateMiddleware({ env, sequelize, redis }) {
  return async function authenticate(req, res, next) {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;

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

    if (redis) {
      try {
        const cached = await redis.get(cacheKey);
        if (cached === '1') isActive = true;
        if (cached === '0') isActive = false;
      } catch {
        // Fall through to DB check if Redis is temporarily unreachable
      }
    }

    if (isActive === null) {
      const [rows] = await sequelize.query(
        `SELECT id FROM user_sessions
         WHERE id = :sessionId AND user_id = :userId
           AND revoked_at IS NULL AND rotated_at IS NULL AND expires_at > NOW()`,
        { replacements: { sessionId, userId } }
      );
      isActive = rows.length > 0;
      if (redis) {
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
