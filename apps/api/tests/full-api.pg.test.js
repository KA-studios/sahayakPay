import { describe, it, expect } from 'vitest';

const pgUrl = process.env.POSTGRES_TEST_URL;

describe.skipIf(!pgUrl)('Full SahayakPay API PostgreSQL Integration', () => {
  it('exercises Users, Planning, AFRE, Voice, Shield, Credit, Consents, Sync & Outbox end-to-end', async () => {
    const request = (await import('supertest')).default;
    const { createSequelize } = await import('../src/db/index.js');
    const { runMigrations } = await import('../src/db/migrate.js');
    const { createApp } = await import('../src/app.js');
    const { loadEnv } = await import('../src/config/env.js');
    const { dispatchPendingOutbox } = await import('../src/modules/outbox/outbox.dispatcher.js');

    const sequelize = createSequelize(pgUrl);
    await runMigrations(sequelize);
    const app = createApp({ env: loadEnv({ NODE_ENV: 'test', DATABASE_URL: pgUrl }), sequelize });

    // 1. Register & profile update
    const reg = await request(app).post('/api/v1/auth/register').send({
      email: `full.${Date.now()}@sahayakpay.test`,
      password: 'RameshStrongPassword!2026',
      fullName: 'Ramesh Kumar',
    });
    expect(reg.status).toBe(201);
    const auth = { Authorization: `Bearer ${reg.body.data.accessToken}` };

    const prof = await request(app).patch('/api/v1/users/me').set(auth).send({ adaptiveMode: 'MERCHANT' });
    expect(prof.status).toBe(200);
    expect(prof.body.data.adaptiveMode).toBe('MERCHANT');

    // 2. Category soft-archive
    const cat = await request(app).post('/api/v1/categories').set(auth).send({ name: 'Kirana', kind: 'INCOME' });
    expect(cat.status).toBe(201);
    const delCat = await request(app).delete(`/api/v1/categories/${cat.body.data.id}`).set(auth);
    expect(delCat.status).toBe(200);
    expect(delCat.body.data.archived).toBe(true);

    // 3. Smart Envelopes (60/25/15) + Auto-Split
    await request(app).post('/api/v1/savings-envelopes').set(auth).send({
      name: 'Shop Stock', envelopeType: 'STOCK', allocationBps: 6000, isProtected: false,
    });
    await request(app).post('/api/v1/savings-envelopes').set(auth).send({
      name: 'Bills', envelopeType: 'BILLS', allocationBps: 2500, isProtected: false,
    });
    await request(app).post('/api/v1/savings-envelopes').set(auth).send({
      name: 'Emergency', envelopeType: 'EMERGENCY', allocationBps: 1500, isProtected: true,
    });
    const split = await request(app).post('/api/v1/savings-envelopes/auto-split').set(auth).send({ amountPaise: '100000' });
    expect(split.status).toBe(201);

    // 4. Obligation + Skip
    const ob = await request(app).post('/api/v1/obligations').set(auth).send({
      title: 'Electricity Bill', amountPaise: '120000', cadence: 'MONTHLY', nextDueDate: '2026-12-12',
    });
    expect(ob.status).toBe(201);
    const skip = await request(app)
      .post(`/api/v1/obligations/${ob.body.data.id}/occurrences/${ob.body.data.nextOccurrenceId}/skip`)
      .set(auth);
    expect(skip.status).toBe(200);
    expect(skip.body.data.status).toBe('SKIPPED');

    // 5. Voice session -> extract -> editable preview PATCH -> confirm -> ledger write
    const vs = await request(app).post('/api/v1/voice/sessions').set(auth).send({ language: 'hi-IN' });
    expect(vs.status).toBe(201);
    const vsList = await request(app).get('/api/v1/voice/sessions').set(auth);
    expect(vsList.status).toBe(200);
    expect(vsList.body.data.length).toBeGreaterThanOrEqual(1);

    const intent = await request(app)
      .post(`/api/v1/voice/sessions/${vs.body.data.id}/intents`)
      .set(auth)
      .send({ transcript: 'Aaj dukan se 1250 rupaye aaye' });
    expect(intent.status).toBe(201);
    expect(intent.body.data.intentType).toBe('LOG_INCOME');

    const patched = await request(app)
      .patch(`/api/v1/voice/intents/${intent.body.data.id}`)
      .set(auth)
      .send({ amountPaise: '150000', merchantName: 'Kirana Counter' });
    expect(patched.status).toBe(200);
    expect(patched.body.data.amountPaise).toBe('150000');

    const confirmed = await request(app)
      .post(`/api/v1/voice/intents/${intent.body.data.id}/confirm`)
      .set(auth);
    expect(confirmed.status).toBe(200);
    expect(confirmed.body.data.transaction.amountPaise).toBe('150000');

    // 6. AFRE Safe-to-Spend
    const sts = await request(app).get('/api/v1/intelligence/safe-to-spend').set(auth);
    expect(sts.status).toBe(200);
    expect(sts.body.data.liquidBalancePaise).toBe('150000');

    // 7. Shield: Trusted contact (encrypted BYTEA) + High-risk evaluation + Guardian decision
    const tc = await request(app).post('/api/v1/shield/trusted-contacts').set(auth).send({
      displayName: 'Priya Sharma', relationship: 'Daughter', phoneOrEmail: '+919800000001',
    });
    expect(tc.status).toBe(201);
    const risk = await request(app).post('/api/v1/shield/evaluate').set(auth).send({
      amountPaise: '850000', recipientIdentifier: '+919800000412', isFirstTimeRecipient: true, isActiveUnknownCall: true,
    });
    expect(risk.status).toBe(201);
    expect(risk.body.data.guardianStatus).toBe('PENDING_GUARDIAN');

    const decide = await request(app)
      .post(`/api/v1/shield/guardian/${risk.body.data.id}/decide`)
      .set(auth)
      .send({ decision: 'REJECTED' });
    expect(decide.status).toBe(200);
    expect(decide.body.data.guardianStatus).toBe('REJECTED');

    // 8. Credit Passport + Consent gate + Affordability simulation
    const passport = await request(app).get('/api/v1/credit/passport').set(auth);
    expect(passport.status).toBe(200);
    const shareBlocked = await request(app).post('/api/v1/credit/passport/share').set(auth);
    expect(shareBlocked.status).toBe(403);

    await request(app).put('/api/v1/consents').set(auth).send({
      consentType: 'CREDIT_PROFILE_SHARING', granted: true,
    });
    const shareOk = await request(app).post('/api/v1/credit/passport/share').set(auth);
    expect(shareOk.status).toBe(201);

    const sim = await request(app).post('/api/v1/credit/affordability/simulate').set(auth).send({
      principalPaise: '300000', repaymentRateBps: 500, annualInterestRatePercent: 12,
    });
    expect(sim.status).toBe(201);
    expect(sim.body.data.zeroIncomeDayProtection).toBe(true);

    // 9. Offline sync conflict detection + Outbox dispatcher
    const syncRes = await request(app).post('/api/v1/sync/push').set(auth).send({
      mutations: [{ entity: 'recurring_obligations', id: ob.body.data.id, baseVersion: 1, patch: {} }],
    });
    expect(syncRes.status).toBe(200);
    expect(syncRes.body.data.results[0].status).toBe('ACCEPTED');

    const dispatched = await dispatchPendingOutbox(sequelize);
    expect(dispatched).toBeGreaterThanOrEqual(1);

    await sequelize.close();
  });
});
