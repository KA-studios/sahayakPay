import { DataTypes } from 'sequelize';

export function defineIdentityModels(sequelize) {
  const User = sequelize.define(
    'User',
    {
      id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
      email: { type: DataTypes.STRING(255), allowNull: false, unique: true },
      passwordHash: { type: DataTypes.TEXT, allowNull: false },
      status: { type: DataTypes.STRING(32), allowNull: false, defaultValue: 'ACTIVE' },
    },
    { tableName: 'users', underscored: true }
  );

  const UserProfile = sequelize.define(
    'UserProfile',
    {
      id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
      userId: { type: DataTypes.UUID, allowNull: false, unique: true },
      fullName: { type: DataTypes.STRING(120), allowNull: false },
      preferredLanguage: { type: DataTypes.STRING(16), allowNull: false, defaultValue: 'hi-IN' },
      adaptiveMode: { type: DataTypes.STRING(32), allowNull: false, defaultValue: 'STANDARD' },
    },
    { tableName: 'user_profiles', underscored: true }
  );

  const Role = sequelize.define(
    'Role',
    {
      id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
      name: { type: DataTypes.STRING(32), allowNull: false, unique: true },
    },
    { tableName: 'roles', underscored: true }
  );

  const UserRole = sequelize.define(
    'UserRole',
    {
      userId: { type: DataTypes.UUID, primaryKey: true },
      roleId: { type: DataTypes.UUID, primaryKey: true },
    },
    { tableName: 'user_roles', underscored: true, updatedAt: false }
  );

  const UserSession = sequelize.define(
    'UserSession',
    {
      id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
      userId: { type: DataTypes.UUID, allowNull: false },
      familyId: { type: DataTypes.UUID, allowNull: false },
      refreshTokenHash: { type: DataTypes.STRING(64), allowNull: false, unique: true },
      expiresAt: { type: DataTypes.DATE, allowNull: false },
      rotatedAt: { type: DataTypes.DATE },
      revokedAt: { type: DataTypes.DATE },
      revokeReason: { type: DataTypes.STRING(64) },
    },
    { tableName: 'user_sessions', underscored: true }
  );

  const UserDevice = sequelize.define(
    'UserDevice',
    {
      id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
      userId: { type: DataTypes.UUID, allowNull: false },
      platform: { type: DataTypes.STRING(16), allowNull: false },
      pushToken: { type: DataTypes.TEXT },
    },
    { tableName: 'user_devices', underscored: true }
  );

  return { User, UserProfile, Role, UserRole, UserSession, UserDevice };
}
