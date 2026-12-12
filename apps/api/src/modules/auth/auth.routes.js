import express from 'express';
import { okResponse, errorResponse } from '@sahayakpay/contracts';
import { registerSchema, loginSchema, refreshSchema } from '@sahayakpay/validation';
import { loginUser, logoutSession, refreshSession, registerUser } from './auth.service.js';
import {
  clearRefreshCookie,
  parseCookies,
  REFRESH_COOKIE_NAME,
  setRefreshCookie,
} from './cookies.js';

export function createAuthRouter({ sequelize, redis, env, authenticate }) {
  const router = express.Router();

  router.post('/register', async (req, res, next) => {
    try {
      const parsed = registerSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(422).json(errorResponse('VALIDATION_ERROR', 'Invalid registration payload', parsed.error.flatten(), req.requestId));
      }
      const data = await registerUser({ sequelize, redis, env }, parsed.data);
      setRefreshCookie(res, data.refreshToken, { env, req });
      return res.status(201).json(okResponse(data, { requestId: req.requestId }));
    } catch (err) {
      return next(err);
    }
  });

  router.post('/login', async (req, res, next) => {
    try {
      const parsed = loginSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(422).json(errorResponse('VALIDATION_ERROR', 'Invalid login payload', parsed.error.flatten(), req.requestId));
      }
      const data = await loginUser({ sequelize, redis, env }, parsed.data);
      setRefreshCookie(res, data.refreshToken, { env, req });
      return res.json(okResponse(data, { requestId: req.requestId }));
    } catch (err) {
      return next(err);
    }
  });

  router.post('/refresh', async (req, res, next) => {
    try {
      const parsed = refreshSchema.safeParse(req.body ?? {});
      if (!parsed.success) {
        return res.status(422).json(errorResponse('VALIDATION_ERROR', 'Invalid refresh payload', parsed.error.flatten(), req.requestId));
      }
      const cookies = parseCookies(req.headers.cookie);
      const refreshToken = parsed.data.refreshToken || cookies[REFRESH_COOKIE_NAME];
      const data = await refreshSession({ sequelize, redis, env }, refreshToken);
      setRefreshCookie(res, data.refreshToken, { env, req });
      return res.json(okResponse(data, { requestId: req.requestId }));
    } catch (err) {
      if (err?.statusCode === 401 || err?.statusCode === 403) {
        clearRefreshCookie(res, { env, req });
      }
      return next(err);
    }
  });

  router.post('/logout', authenticate, async (req, res, next) => {
    try {
      await logoutSession({ sequelize, redis }, req.auth);
      clearRefreshCookie(res, { env, req });
      return res.json(okResponse({ loggedOut: true }, { requestId: req.requestId }));
    } catch (err) {
      return next(err);
    }
  });

  return router;
}
