/**
 * Phase 4 Migration: Budgeting, Savings Goals, Smart Envelopes & Recurring Obligations
 */
export async function up(sequelize) {
  await sequelize.query(`
    CREATE TABLE IF NOT EXISTS budgets (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      category_id UUID REFERENCES transaction_categories(id),
      period_type VARCHAR(16) NOT NULL CHECK (period_type IN ('WEEKLY', 'MONTHLY', 'CUSTOM')),
      limit_paise BIGINT NOT NULL CHECK (limit_paise > 0),
      spent_paise BIGINT NOT NULL DEFAULT 0 CHECK (spent_paise >= 0),
      starts_at TIMESTAMPTZ NOT NULL,
      ends_at TIMESTAMPTZ NOT NULL,
      version INTEGER NOT NULL DEFAULT 1,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS savings_goals (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      name VARCHAR(120) NOT NULL,
      target_paise BIGINT NOT NULL CHECK (target_paise > 0),
      current_paise BIGINT NOT NULL DEFAULT 0 CHECK (current_paise >= 0),
      target_date DATE,
      status VARCHAR(24) NOT NULL DEFAULT 'ACTIVE',
      version INTEGER NOT NULL DEFAULT 1,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS savings_envelopes (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      name VARCHAR(120) NOT NULL,
      envelope_type VARCHAR(32) NOT NULL,
      allocation_bps INTEGER NOT NULL DEFAULT 0 CHECK (allocation_bps >= 0 AND allocation_bps <= 10000),
      balance_paise BIGINT NOT NULL DEFAULT 0 CHECK (balance_paise >= 0),
      is_protected BOOLEAN NOT NULL DEFAULT FALSE,
      version INTEGER NOT NULL DEFAULT 1,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS envelope_movements (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      envelope_id UUID NOT NULL REFERENCES savings_envelopes(id) ON DELETE CASCADE,
      transaction_id UUID REFERENCES transactions(id),
      movement_type VARCHAR(16) NOT NULL CHECK (movement_type IN ('RESERVE', 'RELEASE')),
      amount_paise BIGINT NOT NULL CHECK (amount_paise > 0),
      idempotency_key VARCHAR(128) NOT NULL UNIQUE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS recurring_obligations (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title VARCHAR(120) NOT NULL,
      amount_paise BIGINT NOT NULL CHECK (amount_paise > 0),
      cadence VARCHAR(24) NOT NULL,
      next_due_date DATE NOT NULL,
      auto_reserve BOOLEAN NOT NULL DEFAULT TRUE,
      status VARCHAR(24) NOT NULL DEFAULT 'ACTIVE',
      version INTEGER NOT NULL DEFAULT 1,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS obligation_occurrences (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      obligation_id UUID NOT NULL REFERENCES recurring_obligations(id) ON DELETE CASCADE,
      user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      due_date DATE NOT NULL,
      amount_paise BIGINT NOT NULL CHECK (amount_paise > 0),
      status VARCHAR(16) NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'PAID', 'SKIPPED')),
      transaction_id UUID REFERENCES transactions(id),
      settled_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);
}
