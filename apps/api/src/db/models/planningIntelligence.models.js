import { DataTypes } from 'sequelize';

export function definePlanningAndIntelligenceModels(sequelize) {
  const Budget = sequelize.define(
    'Budget',
    {
      id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
      userId: { type: DataTypes.UUID, allowNull: false },
      categoryId: { type: DataTypes.UUID },
      periodType: { type: DataTypes.STRING(16), allowNull: false },
      limitPaise: { type: DataTypes.BIGINT, allowNull: false },
      spentPaise: { type: DataTypes.BIGINT, allowNull: false, defaultValue: 0 },
      startsAt: { type: DataTypes.DATE, allowNull: false },
      endsAt: { type: DataTypes.DATE, allowNull: false },
      version: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 1 },
    },
    { tableName: 'budgets', underscored: true }
  );

  const SavingsGoal = sequelize.define(
    'SavingsGoal',
    {
      id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
      userId: { type: DataTypes.UUID, allowNull: false },
      name: { type: DataTypes.STRING(120), allowNull: false },
      targetPaise: { type: DataTypes.BIGINT, allowNull: false },
      currentPaise: { type: DataTypes.BIGINT, allowNull: false, defaultValue: 0 },
      targetDate: { type: DataTypes.DATEONLY },
      status: { type: DataTypes.STRING(24), allowNull: false, defaultValue: 'ACTIVE' },
      version: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 1 },
    },
    { tableName: 'savings_goals', underscored: true }
  );

  const SavingsEnvelope = sequelize.define(
    'SavingsEnvelope',
    {
      id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
      userId: { type: DataTypes.UUID, allowNull: false },
      name: { type: DataTypes.STRING(120), allowNull: false },
      envelopeType: { type: DataTypes.STRING(32), allowNull: false },
      allocationBps: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
      balancePaise: { type: DataTypes.BIGINT, allowNull: false, defaultValue: 0 },
      isProtected: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
      version: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 1 },
    },
    { tableName: 'savings_envelopes', underscored: true }
  );

  const EnvelopeMovement = sequelize.define(
    'EnvelopeMovement',
    {
      id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
      userId: { type: DataTypes.UUID, allowNull: false },
      envelopeId: { type: DataTypes.UUID, allowNull: false },
      transactionId: { type: DataTypes.UUID },
      movementType: { type: DataTypes.STRING(16), allowNull: false },
      amountPaise: { type: DataTypes.BIGINT, allowNull: false },
      idempotencyKey: { type: DataTypes.STRING(128), allowNull: false, unique: true },
    },
    { tableName: 'envelope_movements', underscored: true, updatedAt: false }
  );

  const RecurringObligation = sequelize.define(
    'RecurringObligation',
    {
      id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
      userId: { type: DataTypes.UUID, allowNull: false },
      title: { type: DataTypes.STRING(120), allowNull: false },
      amountPaise: { type: DataTypes.BIGINT, allowNull: false },
      cadence: { type: DataTypes.STRING(24), allowNull: false },
      nextDueDate: { type: DataTypes.DATEONLY, allowNull: false },
      autoReserve: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
      status: { type: DataTypes.STRING(24), allowNull: false, defaultValue: 'ACTIVE' },
      version: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 1 },
    },
    { tableName: 'recurring_obligations', underscored: true }
  );

  const ObligationOccurrence = sequelize.define(
    'ObligationOccurrence',
    {
      id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
      obligationId: { type: DataTypes.UUID, allowNull: false },
      userId: { type: DataTypes.UUID, allowNull: false },
      dueDate: { type: DataTypes.DATEONLY, allowNull: false },
      amountPaise: { type: DataTypes.BIGINT, allowNull: false },
      status: { type: DataTypes.STRING(16), allowNull: false, defaultValue: 'PENDING' },
      transactionId: { type: DataTypes.UUID },
      settledAt: { type: DataTypes.DATE },
    },
    { tableName: 'obligation_occurrences', underscored: true }
  );

  const FinancialSnapshot = sequelize.define(
    'FinancialSnapshot',
    {
      id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
      userId: { type: DataTypes.UUID, allowNull: false },
      liquidBalancePaise: { type: DataTypes.BIGINT, allowNull: false },
      upcomingObligationsPaise: { type: DataTypes.BIGINT, allowNull: false },
      protectedReservesPaise: { type: DataTypes.BIGINT, allowNull: false },
      safeToSpendPaise: { type: DataTypes.BIGINT, allowNull: false },
      shortfallPaise: { type: DataTypes.BIGINT, allowNull: false, defaultValue: 0 },
      stressLevel: { type: DataTypes.STRING(24), allowNull: false, defaultValue: 'LOW' },
      snapshotDate: { type: DataTypes.DATEONLY, allowNull: false },
    },
    { tableName: 'financial_snapshots', underscored: true, updatedAt: false }
  );

  const IncomePattern = sequelize.define(
    'IncomePattern',
    {
      id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
      userId: { type: DataTypes.UUID, allowNull: false },
      patternType: { type: DataTypes.STRING(32), allowNull: false },
      avgDailyPaise: { type: DataTypes.BIGINT, allowNull: false, defaultValue: 0 },
      stabilityScore: { type: DataTypes.DECIMAL(5, 2), allowNull: false, defaultValue: 0 },
      activeDays30d: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
    },
    { tableName: 'income_patterns', underscored: true }
  );

  const FinancialRecommendation = sequelize.define(
    'FinancialRecommendation',
    {
      id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
      userId: { type: DataTypes.UUID, allowNull: false },
      recommendationType: { type: DataTypes.STRING(48), allowNull: false },
      title: { type: DataTypes.STRING(160), allowNull: false },
      explanation: { type: DataTypes.TEXT, allowNull: false },
      suggestedAmountPaise: { type: DataTypes.BIGINT },
      status: { type: DataTypes.STRING(24), allowNull: false, defaultValue: 'ACTIVE' },
    },
    { tableName: 'financial_recommendations', underscored: true }
  );

  const FinancialStressAssessment = sequelize.define(
    'FinancialStressAssessment',
    {
      id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
      userId: { type: DataTypes.UUID, allowNull: false },
      stressScore: { type: DataTypes.INTEGER, allowNull: false },
      stressLevel: { type: DataTypes.STRING(24), allowNull: false },
      factors: { type: DataTypes.JSONB, allowNull: false, defaultValue: [] },
    },
    { tableName: 'financial_stress_assessments', underscored: true, updatedAt: false }
  );

  return {
    Budget,
    SavingsGoal,
    SavingsEnvelope,
    EnvelopeMovement,
    RecurringObligation,
    ObligationOccurrence,
    FinancialSnapshot,
    IncomePattern,
    FinancialRecommendation,
    FinancialStressAssessment,
  };
}
