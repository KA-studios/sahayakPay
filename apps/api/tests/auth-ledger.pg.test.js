import { describe, it, expect } from 'vitest';

const pgUrl = process.env.POSTGRES_TEST_URL;

describe.skipIf(!pgUrl)('PostgreSQL Schema, Auth & Ledger Integration', () => {
  it('migrates all 44 tables, initializes all Sequelize models, enforces ledger immutability, idempotency, and token family revocation', async () => {
    const request = (await import('supertest')).default;
    const { createSequelize } = await import('../src/db/index.js');
    const { runMigrations } = await import('../src/db/migrate.js');
    const { initModels } = await import('../src/db/models/index.js');
    const { createApp } = await import('../src/app.js');
    const { loadEnv } = await import('../src/config/env.js');

    const sequelize = createSequelize(pgUrl);
    await runMigrations(sequelize);
    const models = initModels(sequelize);
    expect(Object.keys(models)).toHaveLength(44);

    const [tables] = await sequelize.query(
      `SELECT tablename FROM pg_tables WHERE schemaname = 'public'`
    );
    expect(tables.length).toBeGreaterThanOrEqual(44);

    const app = createApp({ env: loadEnv({ NODE_ENV: 'test', DATABASE_URL: pgUrl }), sequelize });

    const email = `ramesh.${Date.now()}@sahayakpay.test`;
    const reg = await request(app).post('/api/v1/auth/register').send({
      email,
      password: 'RameshStrongPassword!2026',
      fullName: 'Ramesh Kumar',
    });
    expect(reg.status).toBe(201);
    const { accessToken, refreshToken } = reg.body.data;

    // Income posting + idempotent replay + conflict
    const txRes = await request(app)
      .post('/api/v1/transactions')
      .set('Authorization', `Bearer ${accessToken}`)
      .set('Idempotency-Key', 'idem-1')
      .send({ type: 'INCOME', amountPaise: '100000', merchantName: 'Kirana Sale' });
    expect(txRes.status).toBe(201);

    // Immutability trigger check
    await expect(
      sequelize.query(`UPDATE journal_entries SET description = 'tampered' WHERE id = :id`, {
        replacements: { id: txRes.body.data.journalEntryId },
      })
    ).rejects.toThrow(/immutable/i);

    const replay = await request(app)
      .post('/api/v1/transactions')
      .set('Authorization', `Bearer ${accessToken}`)
      .set('Idempotency-Key', 'idem-1')
      .send({ type: 'INCOME', amountPaise: '100000', merchantName: 'Kirana Sale' });
    expect(replay.status).toBe(201);
    expect(replay.body.meta.replayed).toBe(true);

    const conflict = await request(app)
      .post('/api/v1/transactions')
      .set('Authorization', `Bearer ${accessToken}`)
      .set('Idempotency-Key', 'idem-1')
      .send({ type: 'INCOME', amountPaise: '200000', merchantName: 'Kirana Sale' });
    expect(conflict.status).toBe(409);

    // Reversal
    const rev = await request(app)
      .post(`/api/v1/transactions/${txRes.body.data.id}/reverse`)
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ reason: 'Duplicate cash entry' });
    expect(rev.status).toBe(201);

    // Refresh token rotation & reuse family revocation
    const r1 = await request(app).post('/api/v1/auth/refresh').send({ refreshToken });
    expect(r1.status).toBe(200);
    const reuse = await request(app).post('/api/v1/auth/refresh').send({ refreshToken });
    expect(reuse.status).toBe(401);
    expect(reuse.body.error.code).toBe('TOKEN_REUSE_DETECTED');

    await sequelize.close();
  });
});
