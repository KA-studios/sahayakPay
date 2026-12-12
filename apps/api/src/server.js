import 'dotenv/config';
import Redis from 'ioredis';
import { loadEnv } from './config/env.js';
import { createSequelize } from './db/index.js';
import { runMigrations } from './db/migrate.js';
import { createApp } from './app.js';
import { dispatchPendingOutbox } from './modules/outbox/outbox.dispatcher.js';

const env = loadEnv();
const sequelize = createSequelize(env.DATABASE_URL);
const redis = new Redis(env.REDIS_URL, {
  lazyConnect: true,
  maxRetriesPerRequest: 1,
  enableOfflineQueue: false,
});

async function start() {
  await sequelize.authenticate();
  await runMigrations(sequelize);
  await redis.connect().catch(() => {
    console.warn('Redis unavailable at startup; falling back to PostgreSQL session checks');
  });

  // Non-blocking outbox polling for Render free-tier MVP
  setInterval(() => {
    dispatchPendingOutbox(sequelize).catch(() => {});
  }, 15000).unref();

  const app = createApp({ env, sequelize, redis });
  app.listen(env.PORT, () => {
    console.log(`SahayakPay API listening on http://localhost:${env.PORT}`);
  });
}

start().catch((err) => {
  console.error('Failed to start SahayakPay API:', err);
  process.exit(1);
});
