/**
 * Phase 6 Migration: Credit, Notifications, Governance & Integrations
 */
export async function up(sequelize) {
  await sequelize.query(`
    CREATE TABLE IF NOT EXISTS credit_profiles (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id UUID NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
      resilience_score INTEGER NOT NULL DEFAULT 0 CHECK (resilience_score >= 0 AND resilience_score <= 100),
      consistency_tier VARCHAR(32) NOT NULL DEFAULT 'BUILDING',
      metrics JSONB NOT NULL DEFAULT '{}'::jsonb,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS credit_passports (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      credit_profile_id UUID NOT NULL REFERENCES credit_profiles(id) ON DELETE CASCADE,
      passport_token_hash VARCHAR(64) NOT NULL UNIQUE,
      claims JSONB NOT NULL,
      expires_at TIMESTAMPTZ NOT NULL,
      revoked_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS affordability_simulations (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      principal_paise BIGINT NOT NULL CHECK (principal_paise > 0),
      repayment_rate_bps INTEGER NOT NULL CHECK (repayment_rate_bps > 0 AND repayment_rate_bps <= 10000),
      annual_interest_rate_percent NUMERIC(5,2) NOT NULL DEFAULT 0,
      optional_fees_paise BIGINT NOT NULL DEFAULT 0,
      estimated_emi_paise BIGINT NOT NULL DEFAULT 0,
      estimated_total_interest_paise BIGINT NOT NULL DEFAULT 0,
      estimated_total_repayment_paise BIGINT NOT NULL DEFAULT 0,
      estimated_disposable_income_paise BIGINT NOT NULL DEFAULT 0,
      assumptions JSONB NOT NULL DEFAULT '{}'::jsonb,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      channel VARCHAR(16) NOT NULL CHECK (channel IN ('IN_APP', 'PUSH', 'EMAIL', 'SMS')),
      title VARCHAR(160) NOT NULL,
      body TEXT NOT NULL,
      status VARCHAR(24) NOT NULL DEFAULT 'UNREAD',
      read_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS notification_preferences (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id UUID NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
      channels JSONB NOT NULL DEFAULT '{"IN_APP":true,"PUSH":true,"EMAIL":false,"SMS":false}'::jsonb,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS user_consents (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      consent_type VARCHAR(48) NOT NULL,
      granted BOOLEAN NOT NULL DEFAULT FALSE,
      purpose TEXT,
      granted_at TIMESTAMPTZ,
      revoked_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE (user_id, consent_type)
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      actor_id UUID REFERENCES users(id),
      action VARCHAR(64) NOT NULL,
      resource_type VARCHAR(64) NOT NULL,
      resource_id UUID,
      metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS privacy_requests (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      request_type VARCHAR(32) NOT NULL,
      status VARCHAR(24) NOT NULL DEFAULT 'PENDING',
      completed_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS provider_events (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      provider_connection_id UUID NOT NULL REFERENCES provider_connections(id) ON DELETE CASCADE,
      external_event_id VARCHAR(128) NOT NULL,
      payload JSONB NOT NULL,
      status VARCHAR(24) NOT NULL DEFAULT 'RECEIVED',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE (provider_connection_id, external_event_id)
    );

    CREATE TABLE IF NOT EXISTS reconciliation_records (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      provider_connection_id UUID NOT NULL REFERENCES provider_connections(id) ON DELETE CASCADE,
      transaction_id UUID REFERENCES transactions(id),
      status VARCHAR(24) NOT NULL DEFAULT 'MATCHED',
      discrepancy_paise BIGINT NOT NULL DEFAULT 0,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS processed_events (
      consumer_name VARCHAR(64) NOT NULL,
      event_id UUID NOT NULL,
      processed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      PRIMARY KEY (consumer_name, event_id)
    );
  `);
}
