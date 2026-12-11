/**
 * Phase 2 Migration: Provider Connections, Wallets, Financial Accounts, Transactions, Idempotency & Outbox
 * Reconciled per ARCHITECTURE_DECISIONS.md: provider_connections precedes financial_accounts & transactions.
 */
export async function up(sequelize) {
  await sequelize.query(`
    CREATE TABLE IF NOT EXISTS provider_connections (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      provider_code VARCHAR(64) NOT NULL,
      status VARCHAR(32) NOT NULL DEFAULT 'DISCONNECTED',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS wallets (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id UUID NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
      currency CHAR(3) NOT NULL DEFAULT 'INR',
      status VARCHAR(32) NOT NULL DEFAULT 'ACTIVE',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS financial_accounts (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      wallet_id UUID NOT NULL REFERENCES wallets(id) ON DELETE CASCADE,
      provider_connection_id UUID REFERENCES provider_connections(id),
      account_type VARCHAR(32) NOT NULL,
      source_kind VARCHAR(16) NOT NULL DEFAULT 'MANUAL',
      display_name VARCHAR(120) NOT NULL,
      currency CHAR(3) NOT NULL DEFAULT 'INR',
      is_default BOOLEAN NOT NULL DEFAULT FALSE,
      version INTEGER NOT NULL DEFAULT 1,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS transaction_categories (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id UUID REFERENCES users(id) ON DELETE CASCADE,
      name VARCHAR(80) NOT NULL,
      kind VARCHAR(16) NOT NULL,
      is_archived BOOLEAN NOT NULL DEFAULT FALSE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS transactions (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      type VARCHAR(24) NOT NULL,
      status VARCHAR(32) NOT NULL DEFAULT 'POSTED',
      source VARCHAR(24) NOT NULL DEFAULT 'MANUAL',
      amount_paise BIGINT NOT NULL CHECK (amount_paise > 0),
      currency CHAR(3) NOT NULL DEFAULT 'INR',
      source_account_id UUID REFERENCES financial_accounts(id),
      destination_account_id UUID REFERENCES financial_accounts(id),
      category_id UUID REFERENCES transaction_categories(id),
      provider_connection_id UUID REFERENCES provider_connections(id),
      merchant_name VARCHAR(120),
      external_reference VARCHAR(120),
      note VARCHAR(500),
      reversal_of UUID REFERENCES transactions(id),
      confirmed_at TIMESTAMPTZ,
      version INTEGER NOT NULL DEFAULT 1,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE INDEX IF NOT EXISTS idx_transactions_user_created ON transactions(user_id, created_at DESC);

    CREATE TABLE IF NOT EXISTS idempotency_keys (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      operation VARCHAR(64) NOT NULL,
      idempotency_key VARCHAR(128) NOT NULL,
      request_hash VARCHAR(64) NOT NULL,
      response_status INTEGER,
      response_body JSONB,
      expires_at TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '24 hours'),
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE (user_id, operation, idempotency_key)
    );

    CREATE TABLE IF NOT EXISTS outbox_events (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      aggregate_type VARCHAR(64) NOT NULL,
      aggregate_id UUID NOT NULL,
      event_type VARCHAR(64) NOT NULL,
      payload JSONB NOT NULL,
      status VARCHAR(24) NOT NULL DEFAULT 'PENDING',
      retry_count INTEGER NOT NULL DEFAULT 0,
      locked_until TIMESTAMPTZ,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      published_at TIMESTAMPTZ
    );

    CREATE INDEX IF NOT EXISTS idx_outbox_pending ON outbox_events(status, created_at) WHERE status = 'PENDING';
  `);
}
