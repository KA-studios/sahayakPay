import crypto from 'node:crypto';
import {
  generateOpaqueRefreshToken,
  hashPassword,
  hashRefreshToken,
  signAccessToken,
  verifyPassword,
} from './tokens.js';

function makeError(statusCode, code, message) {
  const err = new Error(message);
  err.statusCode = statusCode;
  err.code = code;
  return err;
}

function isRedisReady(redis) {
  return Boolean(redis) && (redis.status === undefined || redis.status === 'ready');
}

export async function registerUser({ sequelize, redis, env }, input) {
  const email = input.email.trim().toLowerCase();
  const fullName = input.fullName.trim();
  const passwordHash = await hashPassword(input.password);
  const refreshToken = generateOpaqueRefreshToken();
  const refreshTokenHash = hashRefreshToken(refreshToken);
  const familyId = crypto.randomUUID();

  const result = await sequelize.transaction(async (transaction) => {
    const [existing] = await sequelize.query(
      `SELECT id FROM users WHERE email = :email`,
      { replacements: { email }, transaction }
    );
    if (existing.length > 0) {
      throw makeError(409, 'EMAIL_ALREADY_EXISTS', 'An account with this email already exists');
    }

    const [[user]] = await sequelize.query(
      `INSERT INTO users (email, password_hash) VALUES (:email, :passwordHash) RETURNING id, email`,
      { replacements: { email, passwordHash }, transaction }
    );

    await sequelize.query(
      `INSERT INTO user_profiles (user_id, full_name, preferred_language, adaptive_mode)
       VALUES (:userId, :fullName, :preferredLanguage, :adaptiveMode)`,
      {
        replacements: {
          userId: user.id,
          fullName,
          preferredLanguage: input.preferredLanguage,
          adaptiveMode: input.adaptiveMode,
        },
        transaction,
      }
    );

    await sequelize.query(
      `INSERT INTO user_roles (user_id, role_id)
       SELECT :userId, id FROM roles WHERE name = 'USER'
       ON CONFLICT DO NOTHING`,
      { replacements: { userId: user.id }, transaction }
    );

    const [[wallet]] = await sequelize.query(
      `INSERT INTO wallets (user_id) VALUES (:userId) RETURNING id`,
      { replacements: { userId: user.id }, transaction }
    );

    const [[cashAccount]] = await sequelize.query(
      `INSERT INTO financial_accounts (user_id, wallet_id, account_type, source_kind, display_name, is_default)
       VALUES (:userId, :walletId, 'CASH', 'MANUAL', 'Cash Wallet', TRUE)
       RETURNING id`,
      { replacements: { userId: user.id, walletId: wallet.id }, transaction }
    );

    // Seed double-entry ledger accounts for this user: ASSET (Cash), INCOME, EXPENSE
    const [[cashLedger]] = await sequelize.query(
      `INSERT INTO ledger_accounts (user_id, financial_account_id, code, account_class, normal_balance)
       VALUES (:userId, :financialAccountId, 'CASH_ASSET', 'ASSET', 'DEBIT')
       RETURNING id`,
      { replacements: { userId: user.id, financialAccountId: cashAccount.id }, transaction }
    );

    const [[incomeLedger]] = await sequelize.query(
      `INSERT INTO ledger_accounts (user_id, code, account_class, normal_balance)
       VALUES (:userId, 'INCOME_GENERAL', 'INCOME', 'CREDIT')
       RETURNING id`,
      { replacements: { userId: user.id }, transaction }
    );

    const [[expenseLedger]] = await sequelize.query(
      `INSERT INTO ledger_accounts (user_id, code, account_class, normal_balance)
       VALUES (:userId, 'EXPENSE_GENERAL', 'EXPENSE', 'DEBIT')
       RETURNING id`,
      { replacements: { userId: user.id }, transaction }
    );

    for (const ledgerId of [cashLedger.id, incomeLedger.id, expenseLedger.id]) {
      await sequelize.query(
        `INSERT INTO account_balances (ledger_account_id, balance_paise) VALUES (:ledgerId, 0)`,
        { replacements: { ledgerId }, transaction }
      );
    }

    const [[session]] = await sequelize.query(
      `INSERT INTO user_sessions (user_id, family_id, refresh_token_hash, expires_at)
       VALUES (:userId, :familyId, :refreshTokenHash, NOW() + INTERVAL '30 days')
       RETURNING id`,
      { replacements: { userId: user.id, familyId, refreshTokenHash }, transaction }
    );

    return {
      user: {
        id: user.id,
        email: user.email,
        fullName,
        preferredLanguage: input.preferredLanguage,
        adaptiveMode: input.adaptiveMode,
      },
      sessionId: session.id,
      walletId: wallet.id,
      defaultAccountId: cashAccount.id,
    };
  });

  if (isRedisReady(redis)) {
    try {
      await redis.set(`session:active:${result.sessionId}`, '1', 'EX', 300);
    } catch {
      // Non-fatal cache warm
    }
  }

  const accessToken = signAccessToken({ userId: result.user.id, sessionId: result.sessionId }, env);
  return {
    user: result.user,
    walletId: result.walletId,
    defaultAccountId: result.defaultAccountId,
    accessToken,
    refreshToken,
  };
}

export async function loginUser({ sequelize, redis, env }, input) {
  const email = input.email.trim().toLowerCase();
  const [users] = await sequelize.query(
    `SELECT u.id, u.email, u.password_hash, u.status,
            p.full_name, p.preferred_language, p.adaptive_mode
     FROM users u
     LEFT JOIN user_profiles p ON p.user_id = u.id
     WHERE u.email = :email`,
    { replacements: { email } }
  );

  if (users.length === 0) {
    throw makeError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');
  }

  const user = users[0];
  const valid = await verifyPassword(user.password_hash, input.password);
  if (!valid) {
    throw makeError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');
  }
  if (user.status !== 'ACTIVE') {
    throw makeError(403, 'ACCOUNT_INACTIVE', 'Account is not active');
  }

  const refreshToken = generateOpaqueRefreshToken();
  const refreshTokenHash = hashRefreshToken(refreshToken);
  const familyId = crypto.randomUUID();

  const [[session]] = await sequelize.query(
    `INSERT INTO user_sessions (user_id, family_id, refresh_token_hash, expires_at)
     VALUES (:userId, :familyId, :refreshTokenHash, NOW() + INTERVAL '30 days')
     RETURNING id`,
    { replacements: { userId: user.id, familyId, refreshTokenHash } }
  );

  if (isRedisReady(redis)) {
    try {
      await redis.set(`session:active:${session.id}`, '1', 'EX', 300);
    } catch {
      // Non-fatal
    }
  }

  const accessToken = signAccessToken({ userId: user.id, sessionId: session.id }, env);
  return {
    user: {
      id: user.id,
      email: user.email,
      fullName: user.full_name ?? null,
      preferredLanguage: user.preferred_language ?? 'hi-IN',
      adaptiveMode: user.adaptive_mode ?? 'STANDARD',
    },
    accessToken,
    refreshToken,
  };
}

export async function refreshSession({ sequelize, redis, env }, refreshToken) {
  if (!refreshToken) {
    throw makeError(401, 'INVALID_REFRESH_TOKEN', 'Refresh token is required');
  }

  const tokenHash = hashRefreshToken(refreshToken);
  const newRefreshToken = generateOpaqueRefreshToken();
  const newTokenHash = hashRefreshToken(newRefreshToken);

  const outcome = await sequelize.transaction(async (transaction) => {
    const [rows] = await sequelize.query(
      `SELECT s.id, s.user_id, s.family_id, s.rotated_at, s.revoked_at, s.expires_at,
              u.email, u.status AS user_status,
              p.full_name, p.preferred_language, p.adaptive_mode
       FROM user_sessions s
       JOIN users u ON u.id = s.user_id
       LEFT JOIN user_profiles p ON p.user_id = u.id
       WHERE s.refresh_token_hash = :tokenHash
       FOR UPDATE OF s`,
      { replacements: { tokenHash }, transaction }
    );

    if (rows.length === 0) {
      throw makeError(401, 'INVALID_REFRESH_TOKEN', 'Invalid refresh token');
    }

    const current = rows[0];

    // Reuse detection: if already rotated or revoked, revoke the entire token family!
    if (current.rotated_at || current.revoked_at) {
      const [revokedRows] = await sequelize.query(
        `UPDATE user_sessions
         SET revoked_at = NOW(), revoke_reason = 'TOKEN_REUSE_DETECTED', updated_at = NOW()
         WHERE family_id = :familyId AND revoked_at IS NULL
         RETURNING id`,
        { replacements: { familyId: current.family_id }, transaction }
      );
      return { reused: true, revokedSessionIds: revokedRows.map((r) => r.id) };
    }

    if (current.user_status !== 'ACTIVE') {
      await sequelize.query(
        `UPDATE user_sessions
         SET revoked_at = NOW(), revoke_reason = 'ACCOUNT_INACTIVE', updated_at = NOW()
         WHERE id = :id AND revoked_at IS NULL`,
        { replacements: { id: current.id }, transaction }
      );
      return { inactive: true, sessionId: current.id };
    }

    if (new Date(current.expires_at) <= new Date()) {
      throw makeError(401, 'REFRESH_TOKEN_EXPIRED', 'Refresh token has expired');
    }

    await sequelize.query(
      `UPDATE user_sessions SET rotated_at = NOW(), updated_at = NOW() WHERE id = :id`,
      { replacements: { id: current.id }, transaction }
    );

    const [[nextSession]] = await sequelize.query(
      `INSERT INTO user_sessions (user_id, family_id, refresh_token_hash, expires_at)
       VALUES (:userId, :familyId, :newTokenHash, NOW() + INTERVAL '30 days')
       RETURNING id`,
      { replacements: { userId: current.user_id, familyId: current.family_id, newTokenHash }, transaction }
    );

    return {
      reused: false,
      inactive: false,
      oldSessionId: current.id,
      nextSessionId: nextSession.id,
      userId: current.user_id,
      user: {
        id: current.user_id,
        email: current.email,
        fullName: current.full_name ?? null,
        preferredLanguage: current.preferred_language ?? 'hi-IN',
        adaptiveMode: current.adaptive_mode ?? 'STANDARD',
      },
    };
  });

  if (outcome.reused) {
    if (isRedisReady(redis)) {
      for (const sid of outcome.revokedSessionIds) {
        await redis.set(`session:active:${sid}`, '0', 'EX', 300).catch(() => {});
      }
    }
    throw makeError(401, 'TOKEN_REUSE_DETECTED', 'Refresh token reuse detected; session family revoked');
  }

  if (outcome.inactive) {
    if (isRedisReady(redis)) {
      await redis.set(`session:active:${outcome.sessionId}`, '0', 'EX', 300).catch(() => {});
    }
    throw makeError(403, 'ACCOUNT_INACTIVE', 'Account is not active');
  }

  if (isRedisReady(redis)) {
    await redis.set(`session:active:${outcome.oldSessionId}`, '0', 'EX', 300).catch(() => {});
    await redis.set(`session:active:${outcome.nextSessionId}`, '1', 'EX', 300).catch(() => {});
  }

  const accessToken = signAccessToken({ userId: outcome.userId, sessionId: outcome.nextSessionId }, env);
  return { user: outcome.user, accessToken, refreshToken: newRefreshToken };
}

export async function logoutSession({ sequelize, redis }, { userId, sessionId }) {
  await sequelize.query(
    `UPDATE user_sessions SET revoked_at = NOW(), revoke_reason = 'LOGOUT', updated_at = NOW()
     WHERE id = :sessionId AND user_id = :userId AND revoked_at IS NULL`,
    { replacements: { sessionId, userId } }
  );

  if (isRedisReady(redis)) {
    await redis.set(`session:active:${sessionId}`, '0', 'EX', 300).catch(() => {});
  }
}
