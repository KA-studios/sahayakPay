import { up as up001 } from './migrations/001_identity_and_sessions.js';
import { up as up002 } from './migrations/002_wallet_transactions_outbox.js';
import { up as up003 } from './migrations/003_double_entry_ledger.js';
import { up as up004 } from './migrations/004_budgeting_savings_obligations.js';
import { up as up005 } from './migrations/005_intelligence_shield_voice.js';
import { up as up006 } from './migrations/006_credit_governance_integrations.js';

const MIGRATION_LOCK_KEY = 72429101;

export async function runMigrations(sequelize) {
  await sequelize.query(`SELECT pg_advisory_lock(${MIGRATION_LOCK_KEY})`);
  try {
    await up001(sequelize);
    await up002(sequelize);
    await up003(sequelize);
    await up004(sequelize);
    await up005(sequelize);
    await up006(sequelize);
  } finally {
    await sequelize.query(`SELECT pg_advisory_unlock(${MIGRATION_LOCK_KEY})`).catch(() => {});
  }
}
