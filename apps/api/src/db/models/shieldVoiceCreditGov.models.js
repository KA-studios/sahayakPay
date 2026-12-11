import { DataTypes } from 'sequelize';

export function defineShieldVoiceCreditGovernanceModels(sequelize) {
  const TrustedContact = sequelize.define(
    'TrustedContact',
    {
      id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
      userId: { type: DataTypes.UUID, allowNull: false },
      displayName: { type: DataTypes.STRING(120), allowNull: false },
      relationship: { type: DataTypes.STRING(64) },
      encryptedContactDetails: { type: DataTypes.BLOB, allowNull: false },
      keyVersion: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 1 },
      isVerified: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
    },
    { tableName: 'trusted_contacts', underscored: true }
  );

  const RiskAssessment = sequelize.define(
    'RiskAssessment',
    {
      id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
      userId: { type: DataTypes.UUID, allowNull: false },
      transactionId: { type: DataTypes.UUID },
      riskScore: { type: DataTypes.INTEGER, allowNull: false },
      decision: { type: DataTypes.STRING(16), allowNull: false },
      guardianStatus: { type: DataTypes.STRING(24), allowNull: false, defaultValue: 'NONE' },
      trustedContactId: { type: DataTypes.UUID },
      reasons: { type: DataTypes.JSONB, allowNull: false, defaultValue: [] },
      expiresAt: { type: DataTypes.DATE },
    },
    { tableName: 'risk_assessments', underscored: true }
  );

  const FraudAlert = sequelize.define(
    'FraudAlert',
    {
      id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
      userId: { type: DataTypes.UUID, allowNull: false },
      riskAssessmentId: { type: DataTypes.UUID, allowNull: false },
      status: { type: DataTypes.STRING(24), allowNull: false, defaultValue: 'OPEN' },
      summary: { type: DataTypes.STRING(255), allowNull: false },
    },
    { tableName: 'fraud_alerts', underscored: true }
  );

  const SecurityEvent = sequelize.define(
    'SecurityEvent',
    {
      id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
      userId: { type: DataTypes.UUID },
      eventType: { type: DataTypes.STRING(64), allowNull: false },
      severity: { type: DataTypes.STRING(16), allowNull: false, defaultValue: 'INFO' },
      metadata: { type: DataTypes.JSONB, allowNull: false, defaultValue: {} },
    },
    { tableName: 'security_events', underscored: true, updatedAt: false }
  );

  const VoiceSession = sequelize.define(
    'VoiceSession',
    {
      id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
      userId: { type: DataTypes.UUID, allowNull: false },
      language: { type: DataTypes.STRING(16), allowNull: false, defaultValue: 'hi-IN' },
      adaptiveMode: { type: DataTypes.STRING(32), allowNull: false, defaultValue: 'STANDARD' },
      status: { type: DataTypes.STRING(24), allowNull: false, defaultValue: 'ACTIVE' },
    },
    { tableName: 'voice_sessions', underscored: true }
  );

  const VoiceIntent = sequelize.define(
    'VoiceIntent',
    {
      id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
      voiceSessionId: { type: DataTypes.UUID, allowNull: false },
      userId: { type: DataTypes.UUID, allowNull: false },
      intentType: { type: DataTypes.STRING(32), allowNull: false },
      transcript: { type: DataTypes.TEXT, allowNull: false },
      amountPaise: { type: DataTypes.BIGINT },
      extractedEntities: { type: DataTypes.JSONB, allowNull: false, defaultValue: {} },
      status: { type: DataTypes.STRING(24), allowNull: false, defaultValue: 'EXTRACTED' },
      expiresAt: { type: DataTypes.DATE },
    },
    { tableName: 'voice_intents', underscored: true }
  );

  const CreditProfile = sequelize.define(
    'CreditProfile',
    {
      id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
      userId: { type: DataTypes.UUID, allowNull: false, unique: true },
      resilienceScore: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
      consistencyTier: { type: DataTypes.STRING(32), allowNull: false, defaultValue: 'BUILDING' },
      metrics: { type: DataTypes.JSONB, allowNull: false, defaultValue: {} },
    },
    { tableName: 'credit_profiles', underscored: true }
  );

  const CreditPassport = sequelize.define(
    'CreditPassport',
    {
      id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
      userId: { type: DataTypes.UUID, allowNull: false },
      creditProfileId: { type: DataTypes.UUID, allowNull: false },
      passportTokenHash: { type: DataTypes.STRING(64), allowNull: false, unique: true },
      claims: { type: DataTypes.JSONB, allowNull: false },
      expiresAt: { type: DataTypes.DATE, allowNull: false },
      revokedAt: { type: DataTypes.DATE },
    },
    { tableName: 'credit_passports', underscored: true, updatedAt: false }
  );

  const AffordabilitySimulation = sequelize.define(
    'AffordabilitySimulation',
    {
      id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
      userId: { type: DataTypes.UUID, allowNull: false },
      principalPaise: { type: DataTypes.BIGINT, allowNull: false },
      repaymentRateBps: { type: DataTypes.INTEGER, allowNull: false },
      annualInterestRatePercent: { type: DataTypes.DECIMAL(5, 2), allowNull: false, defaultValue: 0 },
      optionalFeesPaise: { type: DataTypes.BIGINT, allowNull: false, defaultValue: 0 },
      estimatedEmiPaise: { type: DataTypes.BIGINT, allowNull: false, defaultValue: 0 },
      estimatedTotalInterestPaise: { type: DataTypes.BIGINT, allowNull: false, defaultValue: 0 },
      estimatedTotalRepaymentPaise: { type: DataTypes.BIGINT, allowNull: false, defaultValue: 0 },
      estimatedDisposableIncomePaise: { type: DataTypes.BIGINT, allowNull: false, defaultValue: 0 },
      assumptions: { type: DataTypes.JSONB, allowNull: false, defaultValue: {} },
    },
    { tableName: 'affordability_simulations', underscored: true, updatedAt: false }
  );

  const Notification = sequelize.define(
    'Notification',
    {
      id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
      userId: { type: DataTypes.UUID, allowNull: false },
      channel: { type: DataTypes.STRING(16), allowNull: false },
      title: { type: DataTypes.STRING(160), allowNull: false },
      body: { type: DataTypes.TEXT, allowNull: false },
      status: { type: DataTypes.STRING(24), allowNull: false, defaultValue: 'UNREAD' },
      readAt: { type: DataTypes.DATE },
    },
    { tableName: 'notifications', underscored: true, updatedAt: false }
  );

  const NotificationPreference = sequelize.define(
    'NotificationPreference',
    {
      id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
      userId: { type: DataTypes.UUID, allowNull: false, unique: true },
      channels: { type: DataTypes.JSONB, allowNull: false },
    },
    { tableName: 'notification_preferences', underscored: true }
  );

  const UserConsent = sequelize.define(
    'UserConsent',
    {
      id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
      userId: { type: DataTypes.UUID, allowNull: false },
      consentType: { type: DataTypes.STRING(48), allowNull: false },
      granted: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
      purpose: { type: DataTypes.TEXT },
      grantedAt: { type: DataTypes.DATE },
      revokedAt: { type: DataTypes.DATE },
    },
    { tableName: 'user_consents', underscored: true }
  );

  const AuditLog = sequelize.define(
    'AuditLog',
    {
      id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
      actorId: { type: DataTypes.UUID },
      action: { type: DataTypes.STRING(64), allowNull: false },
      resourceType: { type: DataTypes.STRING(64), allowNull: false },
      resourceId: { type: DataTypes.UUID },
      metadata: { type: DataTypes.JSONB, allowNull: false, defaultValue: {} },
    },
    { tableName: 'audit_logs', underscored: true, updatedAt: false }
  );

  const PrivacyRequest = sequelize.define(
    'PrivacyRequest',
    {
      id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
      userId: { type: DataTypes.UUID, allowNull: false },
      requestType: { type: DataTypes.STRING(32), allowNull: false },
      status: { type: DataTypes.STRING(24), allowNull: false, defaultValue: 'PENDING' },
      completedAt: { type: DataTypes.DATE },
    },
    { tableName: 'privacy_requests', underscored: true }
  );

  const ProviderEvent = sequelize.define(
    'ProviderEvent',
    {
      id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
      providerConnectionId: { type: DataTypes.UUID, allowNull: false },
      externalEventId: { type: DataTypes.STRING(128), allowNull: false },
      payload: { type: DataTypes.JSONB, allowNull: false },
      status: { type: DataTypes.STRING(24), allowNull: false, defaultValue: 'RECEIVED' },
    },
    { tableName: 'provider_events', underscored: true, updatedAt: false }
  );

  const ReconciliationRecord = sequelize.define(
    'ReconciliationRecord',
    {
      id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
      providerConnectionId: { type: DataTypes.UUID, allowNull: false },
      transactionId: { type: DataTypes.UUID },
      status: { type: DataTypes.STRING(24), allowNull: false, defaultValue: 'MATCHED' },
      discrepancyPaise: { type: DataTypes.BIGINT, allowNull: false, defaultValue: 0 },
    },
    { tableName: 'reconciliation_records', underscored: true }
  );

  const ProcessedEvent = sequelize.define(
    'ProcessedEvent',
    {
      consumerName: { type: DataTypes.STRING(64), primaryKey: true },
      eventId: { type: DataTypes.UUID, primaryKey: true },
      processedAt: { type: DataTypes.DATE, allowNull: false },
    },
    { tableName: 'processed_events', underscored: true, createdAt: false, updatedAt: false }
  );

  return {
    TrustedContact,
    RiskAssessment,
    FraudAlert,
    SecurityEvent,
    VoiceSession,
    VoiceIntent,
    CreditProfile,
    CreditPassport,
    AffordabilitySimulation,
    Notification,
    NotificationPreference,
    UserConsent,
    AuditLog,
    PrivacyRequest,
    ProviderEvent,
    ReconciliationRecord,
    ProcessedEvent,
  };
}
