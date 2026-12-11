import crypto from 'node:crypto';
import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import pinoHttp from 'pino-http';
import { okResponse, errorResponse } from '@sahayakpay/contracts';
import { loadEnv } from './config/env.js';
import { createAuthenticateMiddleware } from './middleware/authenticate.js';
import { createOriginVerifyMiddleware } from './middleware/originVerify.js';
import { createRateLimiters } from './middleware/rateLimit.js';
import { createAuthRouter } from './modules/auth/auth.routes.js';
import { createWalletRouter } from './modules/wallet/wallet.routes.js';
import { createUsersAndAccountsRouter } from './modules/users/users.routes.js';
import { createPlanningRouter } from './modules/planning/planning.routes.js';
import { createIntelligenceRouter } from './modules/intelligence/intelligence.routes.js';
import { createVoiceRouter } from './modules/voice/voice.routes.js';
import { createShieldRouter } from './modules/shield/shield.routes.js';
import { createCreditRouter } from './modules/credit/credit.routes.js';
import { createGovernanceRouter } from './modules/governance/governance.routes.js';

export function createApp({ env: customEnv, sequelize = null, redis = null, forceRateLimit = false } = {}) {
  const env = customEnv ?? loadEnv();
  const app = express();

  if (env.NODE_ENV === 'production') {
    app.set('trust proxy', 1);
  }

  app.use(helmet());
  app.use(
    cors({
      origin: env.CORS_ORIGINS.split(',').map((o) => o.trim()),
      credentials: true,
    })
  );
  app.use(express.json({ limit: '1mb' }));

  app.use((req, res, next) => {
    req.requestId = req.headers['x-request-id'] || crypto.randomUUID();
    res.setHeader('X-Request-ID', req.requestId);
    next();
  });

  app.use(createOriginVerifyMiddleware({ env }));

  if (env.NODE_ENV !== 'test') {
    app.use(pinoHttp({ customProps: (req) => ({ requestId: req.requestId }) }));
  }

  app.get('/healthz', (req, res) => {
    res.json(okResponse({ status: 'ok', service: 'sahayakpay-api' }, { requestId: req.requestId }));
  });

  app.get('/readyz', async (req, res) => {
    if (sequelize) {
      await sequelize.authenticate();
    }
    res.json(okResponse({ status: 'ready' }, { requestId: req.requestId }));
  });

  const { apiLimiter, authLimiter } = createRateLimiters({ env, forceEnable: forceRateLimit });

  const apiV1 = express.Router();
  apiV1.use(apiLimiter);
  apiV1.get('/', (req, res) => {
    res.json(okResponse({ version: 'v1', name: 'SahayakPay API' }, { requestId: req.requestId }));
  });

  if (sequelize) {
    const authenticate = createAuthenticateMiddleware({ env, sequelize, redis });
    apiV1.use('/auth', authLimiter, createAuthRouter({ sequelize, redis, env, authenticate }));
    apiV1.use('/', createWalletRouter({ sequelize, authenticate }));
    apiV1.use('/', createUsersAndAccountsRouter({ sequelize, authenticate }));
    apiV1.use('/', createPlanningRouter({ sequelize, authenticate }));
    apiV1.use('/', createIntelligenceRouter({ sequelize, authenticate }));
    apiV1.use('/', createVoiceRouter({ sequelize, env, authenticate }));
    apiV1.use('/', createShieldRouter({ sequelize, env, authenticate }));
    apiV1.use('/', createCreditRouter({ sequelize, authenticate }));
    apiV1.use('/', createGovernanceRouter({ sequelize, authenticate }));
  }

  app.use('/api/v1', apiV1);

  app.use((req, res) => {
    res.status(404).json(errorResponse('NOT_FOUND', `Route ${req.method} ${req.path} not found`, null, req.requestId));
  });

  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, _next) => {
    const status = err.statusCode || 500;
    const code = err.code || 'INTERNAL_SERVER_ERROR';
    res.status(status).json(errorResponse(code, err.message || 'Unexpected error', null, req.requestId));
  });

  return app;
}
