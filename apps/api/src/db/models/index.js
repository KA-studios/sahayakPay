import { defineIdentityModels } from './identity.models.js';
import { defineWalletAndLedgerModels } from './walletLedger.models.js';
import { definePlanningAndIntelligenceModels } from './planningIntelligence.models.js';
import { defineShieldVoiceCreditGovernanceModels } from './shieldVoiceCreditGov.models.js';

export function initModels(sequelize) {
  const models = {
    ...defineIdentityModels(sequelize),
    ...defineWalletAndLedgerModels(sequelize),
    ...definePlanningAndIntelligenceModels(sequelize),
    ...defineShieldVoiceCreditGovernanceModels(sequelize),
  };

  models.User.hasOne(models.UserProfile, { foreignKey: 'userId' });
  models.UserProfile.belongsTo(models.User, { foreignKey: 'userId' });

  models.User.hasOne(models.Wallet, { foreignKey: 'userId' });
  models.Wallet.belongsTo(models.User, { foreignKey: 'userId' });

  models.Wallet.hasMany(models.FinancialAccount, { foreignKey: 'walletId' });
  models.FinancialAccount.belongsTo(models.Wallet, { foreignKey: 'walletId' });

  models.JournalEntry.hasMany(models.JournalLine, { foreignKey: 'journalEntryId' });
  models.JournalLine.belongsTo(models.JournalEntry, { foreignKey: 'journalEntryId' });

  models.RecurringObligation.hasMany(models.ObligationOccurrence, { foreignKey: 'obligationId' });
  models.ObligationOccurrence.belongsTo(models.RecurringObligation, { foreignKey: 'obligationId' });

  models.VoiceSession.hasMany(models.VoiceIntent, { foreignKey: 'voiceSessionId' });
  models.VoiceIntent.belongsTo(models.VoiceSession, { foreignKey: 'voiceSessionId' });

  return models;
}
