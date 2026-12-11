import { DataTypes } from 'sequelize';

export function defineWalletAndLedgerModels(sequelize) {
  const ProviderConnection = sequelize.define(
    'ProviderConnection',
    {
      id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
      userId: { type: DataTypes.UUID, allowNull: false },
      providerCode: { type: DataTypes.STRING(64), allowNull: false },
      status: { type: DataTypes.STRING(32), allowNull: false, defaultValue: 'DISCONNECTED' },
    },
    { tableName: 'provider_connections', underscored: true }
  );

  const Wallet = sequelize.define(
    'Wallet',
    {
      id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
      userId: { type: DataTypes.UUID, allowNull: false, unique: true },
      currency: { type: DataTypes.CHAR(3), allowNull: false, defaultValue: 'INR' },
      status: { type: DataTypes.STRING(32), allowNull: false, defaultValue: 'ACTIVE' },
    },
    { tableName: 'wallets', underscored: true }
  );

  const FinancialAccount = sequelize.define(
    'FinancialAccount',
    {
      id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
      userId: { type: DataTypes.UUID, allowNull: false },
      walletId: { type: DataTypes.UUID, allowNull: false },
      providerConnectionId: { type: DataTypes.UUID },
      accountType: { type: DataTypes.STRING(32), allowNull: false },
      sourceKind: { type: DataTypes.STRING(16), allowNull: false, defaultValue: 'MANUAL' },
      displayName: { type: DataTypes.STRING(120), allowNull: false },
      currency: { type: DataTypes.CHAR(3), allowNull: false, defaultValue: 'INR' },
      isDefault: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
      version: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 1 },
    },
    { tableName: 'financial_accounts', underscored: true }
  );

  const TransactionCategory = sequelize.define(
    'TransactionCategory',
    {
      id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
      userId: { type: DataTypes.UUID },
      name: { type: DataTypes.STRING(80), allowNull: false },
      kind: { type: DataTypes.STRING(16), allowNull: false },
      isArchived: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
    },
    { tableName: 'transaction_categories', underscored: true }
  );

  const Transaction = sequelize.define(
    'Transaction',
    {
      id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
      userId: { type: DataTypes.UUID, allowNull: false },
      type: { type: DataTypes.STRING(24), allowNull: false },
      status: { type: DataTypes.STRING(32), allowNull: false, defaultValue: 'POSTED' },
      source: { type: DataTypes.STRING(24), allowNull: false, defaultValue: 'MANUAL' },
      amountPaise: { type: DataTypes.BIGINT, allowNull: false },
      currency: { type: DataTypes.CHAR(3), allowNull: false, defaultValue: 'INR' },
      sourceAccountId: { type: DataTypes.UUID },
      destinationAccountId: { type: DataTypes.UUID },
      categoryId: { type: DataTypes.UUID },
      providerConnectionId: { type: DataTypes.UUID },
      merchantName: { type: DataTypes.STRING(120) },
      externalReference: { type: DataTypes.STRING(120) },
      note: { type: DataTypes.STRING(500) },
      reversalOf: { type: DataTypes.UUID },
      confirmedAt: { type: DataTypes.DATE },
      version: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 1 },
    },
    { tableName: 'transactions', underscored: true }
  );

  const IdempotencyKey = sequelize.define(
    'IdempotencyKey',
    {
      id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
      userId: { type: DataTypes.UUID, allowNull: false },
      operation: { type: DataTypes.STRING(64), allowNull: false },
      idempotencyKey: { type: DataTypes.STRING(128), allowNull: false },
      requestHash: { type: DataTypes.STRING(64), allowNull: false },
      responseStatus: { type: DataTypes.INTEGER },
      responseBody: { type: DataTypes.JSONB },
      expiresAt: { type: DataTypes.DATE, allowNull: false },
    },
    { tableName: 'idempotency_keys', underscored: true, updatedAt: false }
  );

  const OutboxEvent = sequelize.define(
    'OutboxEvent',
    {
      id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
      aggregateType: { type: DataTypes.STRING(64), allowNull: false },
      aggregateId: { type: DataTypes.UUID, allowNull: false },
      eventType: { type: DataTypes.STRING(64), allowNull: false },
      payload: { type: DataTypes.JSONB, allowNull: false },
      status: { type: DataTypes.STRING(24), allowNull: false, defaultValue: 'PENDING' },
      retryCount: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
      lockedUntil: { type: DataTypes.DATE },
      publishedAt: { type: DataTypes.DATE },
    },
    { tableName: 'outbox_events', underscored: true, updatedAt: false }
  );

  const LedgerAccount = sequelize.define(
    'LedgerAccount',
    {
      id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
      userId: { type: DataTypes.UUID },
      financialAccountId: { type: DataTypes.UUID },
      code: { type: DataTypes.STRING(64), allowNull: false },
      accountClass: { type: DataTypes.STRING(16), allowNull: false },
      normalBalance: { type: DataTypes.STRING(8), allowNull: false },
      currency: { type: DataTypes.CHAR(3), allowNull: false, defaultValue: 'INR' },
    },
    { tableName: 'ledger_accounts', underscored: true, updatedAt: false }
  );

  const JournalEntry = sequelize.define(
    'JournalEntry',
    {
      id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
      userId: { type: DataTypes.UUID, allowNull: false },
      transactionId: { type: DataTypes.UUID },
      postingKey: { type: DataTypes.STRING(128), allowNull: false, unique: true },
      status: { type: DataTypes.STRING(16), allowNull: false, defaultValue: 'POSTED' },
      description: { type: DataTypes.STRING(255), allowNull: false },
      reversalOf: { type: DataTypes.UUID },
      postedAt: { type: DataTypes.DATE, allowNull: false },
    },
    { tableName: 'journal_entries', underscored: true, updatedAt: false }
  );

  const JournalLine = sequelize.define(
    'JournalLine',
    {
      id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
      journalEntryId: { type: DataTypes.UUID, allowNull: false },
      ledgerAccountId: { type: DataTypes.UUID, allowNull: false },
      debitPaise: { type: DataTypes.BIGINT, allowNull: false, defaultValue: 0 },
      creditPaise: { type: DataTypes.BIGINT, allowNull: false, defaultValue: 0 },
    },
    { tableName: 'journal_lines', underscored: true, updatedAt: false }
  );

  const AccountBalance = sequelize.define(
    'AccountBalance',
    {
      ledgerAccountId: { type: DataTypes.UUID, primaryKey: true },
      balancePaise: { type: DataTypes.BIGINT, allowNull: false, defaultValue: 0 },
      version: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 1 },
    },
    { tableName: 'account_balances', underscored: true, createdAt: false }
  );

  return {
    ProviderConnection,
    Wallet,
    FinancialAccount,
    TransactionCategory,
    Transaction,
    IdempotencyKey,
    OutboxEvent,
    LedgerAccount,
    JournalEntry,
    JournalLine,
    AccountBalance,
  };
}
