/**
 * Phase 3 Migration: Immutable Double-Entry Ledger & Account Balances
 */
export async function up(sequelize) {
  await sequelize.query(`
    CREATE TABLE IF NOT EXISTS ledger_accounts (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id UUID REFERENCES users(id) ON DELETE CASCADE,
      financial_account_id UUID REFERENCES financial_accounts(id),
      code VARCHAR(64) NOT NULL,
      account_class VARCHAR(16) NOT NULL CHECK (account_class IN ('ASSET', 'LIABILITY', 'EQUITY', 'INCOME', 'EXPENSE')),
      normal_balance VARCHAR(8) NOT NULL CHECK (normal_balance IN ('DEBIT', 'CREDIT')),
      currency CHAR(3) NOT NULL DEFAULT 'INR',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE (user_id, code)
    );

    CREATE TABLE IF NOT EXISTS journal_entries (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      transaction_id UUID REFERENCES transactions(id),
      posting_key VARCHAR(128) NOT NULL UNIQUE,
      status VARCHAR(16) NOT NULL DEFAULT 'POSTED' CHECK (status IN ('DRAFT', 'POSTED')),
      description VARCHAR(255) NOT NULL,
      reversal_of UUID REFERENCES journal_entries(id),
      posted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS journal_lines (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      journal_entry_id UUID NOT NULL REFERENCES journal_entries(id) ON DELETE RESTRICT,
      ledger_account_id UUID NOT NULL REFERENCES ledger_accounts(id) ON DELETE RESTRICT,
      debit_paise BIGINT NOT NULL DEFAULT 0 CHECK (debit_paise >= 0),
      credit_paise BIGINT NOT NULL DEFAULT 0 CHECK (credit_paise >= 0),
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      CHECK ((debit_paise > 0 AND credit_paise = 0) OR (credit_paise > 0 AND debit_paise = 0))
    );

    CREATE INDEX IF NOT EXISTS idx_journal_lines_entry ON journal_lines(journal_entry_id);

    CREATE TABLE IF NOT EXISTS account_balances (
      ledger_account_id UUID PRIMARY KEY REFERENCES ledger_accounts(id) ON DELETE RESTRICT,
      balance_paise BIGINT NOT NULL DEFAULT 0,
      version INTEGER NOT NULL DEFAULT 1,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    -- Immutability trigger: forbid UPDATE or DELETE on posted journal_entries and journal_lines
    CREATE OR REPLACE FUNCTION protect_posted_ledger()
    RETURNS TRIGGER AS $$
    BEGIN
      RAISE EXCEPTION 'Posted ledger records are immutable; use a compensating reversal entry';
    END;
    $$ LANGUAGE plpgsql;

    DROP TRIGGER IF EXISTS trg_protect_journal_entries ON journal_entries;
    CREATE TRIGGER trg_protect_journal_entries
      BEFORE UPDATE OR DELETE ON journal_entries
      FOR EACH ROW
      EXECUTE FUNCTION protect_posted_ledger();

    DROP TRIGGER IF EXISTS trg_protect_journal_lines ON journal_lines;
    CREATE TRIGGER trg_protect_journal_lines
      BEFORE UPDATE OR DELETE ON journal_lines
      FOR EACH ROW
      EXECUTE FUNCTION protect_posted_ledger();
  `);
}
