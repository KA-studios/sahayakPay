/**
 * Phase 5 Migration: Intelligence (AFRE), Shield & Voice
 */
export async function up(sequelize) {
  await sequelize.query(`
    CREATE TABLE IF NOT EXISTS financial_snapshots (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      liquid_balance_paise BIGINT NOT NULL,
      upcoming_obligations_paise BIGINT NOT NULL,
      protected_reserves_paise BIGINT NOT NULL,
      safe_to_spend_paise BIGINT NOT NULL,
      shortfall_paise BIGINT NOT NULL DEFAULT 0,
      stress_level VARCHAR(24) NOT NULL DEFAULT 'LOW',
      snapshot_date DATE NOT NULL DEFAULT CURRENT_DATE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS income_patterns (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      pattern_type VARCHAR(32) NOT NULL,
      avg_daily_paise BIGINT NOT NULL DEFAULT 0,
      stability_score NUMERIC(5,2) NOT NULL DEFAULT 0,
      active_days_30d INTEGER NOT NULL DEFAULT 0,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS financial_recommendations (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      recommendation_type VARCHAR(48) NOT NULL,
      title VARCHAR(160) NOT NULL,
      explanation TEXT NOT NULL,
      suggested_amount_paise BIGINT,
      status VARCHAR(24) NOT NULL DEFAULT 'ACTIVE',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS financial_stress_assessments (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      stress_score INTEGER NOT NULL CHECK (stress_score >= 0 AND stress_score <= 100),
      stress_level VARCHAR(24) NOT NULL,
      factors JSONB NOT NULL DEFAULT '[]'::jsonb,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS trusted_contacts (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      display_name VARCHAR(120) NOT NULL,
      relationship VARCHAR(64),
      encrypted_contact_details BYTEA NOT NULL,
      key_version INTEGER NOT NULL DEFAULT 1,
      is_verified BOOLEAN NOT NULL DEFAULT FALSE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS risk_assessments (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      transaction_id UUID REFERENCES transactions(id),
      risk_score INTEGER NOT NULL CHECK (risk_score >= 0 AND risk_score <= 100),
      decision VARCHAR(16) NOT NULL CHECK (decision IN ('ALLOW', 'WARN', 'VERIFY', 'REVIEW')),
      guardian_status VARCHAR(24) NOT NULL DEFAULT 'NONE' CHECK (guardian_status IN ('NONE', 'PENDING_GUARDIAN', 'APPROVED', 'REJECTED', 'EXPIRED')),
      trusted_contact_id UUID REFERENCES trusted_contacts(id),
      reasons JSONB NOT NULL DEFAULT '[]'::jsonb,
      expires_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS fraud_alerts (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      risk_assessment_id UUID NOT NULL REFERENCES risk_assessments(id) ON DELETE CASCADE,
      status VARCHAR(24) NOT NULL DEFAULT 'OPEN',
      summary VARCHAR(255) NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS security_events (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id UUID REFERENCES users(id) ON DELETE CASCADE,
      event_type VARCHAR(64) NOT NULL,
      severity VARCHAR(16) NOT NULL DEFAULT 'INFO',
      metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS voice_sessions (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      language VARCHAR(16) NOT NULL DEFAULT 'hi-IN',
      adaptive_mode VARCHAR(32) NOT NULL DEFAULT 'STANDARD',
      status VARCHAR(24) NOT NULL DEFAULT 'ACTIVE',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS voice_intents (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      voice_session_id UUID NOT NULL REFERENCES voice_sessions(id) ON DELETE CASCADE,
      user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      intent_type VARCHAR(32) NOT NULL,
      transcript TEXT NOT NULL,
      amount_paise BIGINT,
      extracted_entities JSONB NOT NULL DEFAULT '{}'::jsonb,
      status VARCHAR(24) NOT NULL DEFAULT 'EXTRACTED' CHECK (status IN ('EXTRACTED', 'INVALID', 'PENDING_CONFIRMATION', 'CONFIRMED', 'EXECUTED', 'CANCELLED', 'EXPIRED')),
      expires_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);
}
