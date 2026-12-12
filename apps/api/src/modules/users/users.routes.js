import express from 'express';
import { okResponse, errorResponse } from '@sahayakpay/contracts';
import {
  createCategorySchema,
  createFinancialAccountSchema,
  pushTokenSchema,
  updateProfileSchema,
} from '@sahayakpay/validation';

export function createUsersAndAccountsRouter({ sequelize, authenticate }) {
  const router = express.Router();

  router.get('/users/me', authenticate, async (req, res, next) => {
    try {
      const [rows] = await sequelize.query(
        `SELECT u.id, u.email, u.status, p.full_name, p.preferred_language, p.adaptive_mode
         FROM users u
         LEFT JOIN user_profiles p ON p.user_id = u.id
         WHERE u.id = :userId`,
        { replacements: { userId: req.auth.userId } }
      );
      if (rows.length === 0) {
        return res.status(404).json(errorResponse('NOT_FOUND', 'User not found', null, req.requestId));
      }
      const row = rows[0];
      return res.json(
        okResponse(
          {
            id: row.id,
            email: row.email,
            status: row.status,
            fullName: row.full_name,
            preferredLanguage: row.preferred_language,
            adaptiveMode: row.adaptive_mode,
          },
          { requestId: req.requestId }
        )
      );
    } catch (err) {
      return next(err);
    }
  });

  router.patch('/users/me', authenticate, async (req, res, next) => {
    try {
      const parsed = updateProfileSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(422).json(errorResponse('VALIDATION_ERROR', 'Invalid profile update', parsed.error.flatten(), req.requestId));
      }
      const { fullName, preferredLanguage, adaptiveMode } = parsed.data;
      const [[updated]] = await sequelize.query(
        `UPDATE user_profiles
         SET full_name = COALESCE(:fullName, full_name),
             preferred_language = COALESCE(:preferredLanguage, preferred_language),
             adaptive_mode = COALESCE(:adaptiveMode, adaptive_mode),
             updated_at = NOW()
         WHERE user_id = :userId
         RETURNING full_name, preferred_language, adaptive_mode`,
        {
          replacements: {
            userId: req.auth.userId,
            fullName: fullName ?? null,
            preferredLanguage: preferredLanguage ?? null,
            adaptiveMode: adaptiveMode ?? null,
          },
        }
      );
      return res.json(
        okResponse(
          {
            fullName: updated.full_name,
            preferredLanguage: updated.preferred_language,
            adaptiveMode: updated.adaptive_mode,
          },
          { requestId: req.requestId }
        )
      );
    } catch (err) {
      return next(err);
    }
  });

  // Reconciled route per ARCHITECTURE_DECISIONS.md
  router.put('/users/me/devices/:deviceId/push-token', authenticate, async (req, res, next) => {
    try {
      const parsed = pushTokenSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(422).json(errorResponse('VALIDATION_ERROR', 'Invalid push token payload', parsed.error.flatten(), req.requestId));
      }
      const [[device]] = await sequelize.query(
        `INSERT INTO user_devices (id, user_id, platform, push_token)
         VALUES (:deviceId, :userId, :platform, :pushToken)
         ON CONFLICT (id) DO UPDATE
           SET push_token = EXCLUDED.push_token, platform = EXCLUDED.platform, updated_at = NOW()
         RETURNING id, platform`,
        {
          replacements: {
            deviceId: req.params.deviceId,
            userId: req.auth.userId,
            platform: parsed.data.platform,
            pushToken: parsed.data.pushToken,
          },
        }
      );
      return res.json(okResponse(device, { requestId: req.requestId }));
    } catch (err) {
      return next(err);
    }
  });

  router.get('/financial-accounts', authenticate, async (req, res, next) => {
    try {
      const [rows] = await sequelize.query(
        `SELECT id, account_type, source_kind, display_name, currency, is_default, version
         FROM financial_accounts WHERE user_id = :userId ORDER BY is_default DESC, created_at ASC`,
        { replacements: { userId: req.auth.userId } }
      );
      return res.json(okResponse(rows, { requestId: req.requestId }));
    } catch (err) {
      return next(err);
    }
  });

  router.post('/financial-accounts', authenticate, async (req, res, next) => {
    try {
      const parsed = createFinancialAccountSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(422).json(errorResponse('VALIDATION_ERROR', 'Invalid account payload', parsed.error.flatten(), req.requestId));
      }
      const [[wallet]] = await sequelize.query(`SELECT id FROM wallets WHERE user_id = :userId`, {
        replacements: { userId: req.auth.userId },
      });
      const [[created]] = await sequelize.query(
        `INSERT INTO financial_accounts (user_id, wallet_id, account_type, source_kind, display_name)
         VALUES (:userId, :walletId, :accountType, 'MANUAL', :displayName)
         RETURNING id, account_type, display_name, currency, version`,
        {
          replacements: {
            userId: req.auth.userId,
            walletId: wallet.id,
            accountType: parsed.data.accountType,
            displayName: parsed.data.displayName,
          },
        }
      );
      return res.status(201).json(okResponse(created, { requestId: req.requestId }));
    } catch (err) {
      return next(err);
    }
  });

  router.get('/categories', authenticate, async (req, res, next) => {
    try {
      const [rows] = await sequelize.query(
        `SELECT id, name, kind, is_archived FROM transaction_categories
         WHERE (user_id = :userId OR user_id IS NULL) AND is_archived = FALSE
         ORDER BY name ASC`,
        { replacements: { userId: req.auth.userId } }
      );
      return res.json(okResponse(rows, { requestId: req.requestId }));
    } catch (err) {
      return next(err);
    }
  });

  router.post('/categories', authenticate, async (req, res, next) => {
    try {
      const parsed = createCategorySchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(422).json(errorResponse('VALIDATION_ERROR', 'Invalid category payload', parsed.error.flatten(), req.requestId));
      }
      const [[created]] = await sequelize.query(
        `INSERT INTO transaction_categories (user_id, name, kind)
         VALUES (:userId, :name, :kind)
         RETURNING id, name, kind, is_archived`,
        { replacements: { userId: req.auth.userId, name: parsed.data.name, kind: parsed.data.kind } }
      );
      return res.status(201).json(okResponse(created, { requestId: req.requestId }));
    } catch (err) {
      return next(err);
    }
  });

  // Soft-archive category per ARCHITECTURE_DECISIONS.md
  router.delete('/categories/:categoryId', authenticate, async (req, res, next) => {
    try {
      const [rows] = await sequelize.query(
        `UPDATE transaction_categories SET is_archived = TRUE, updated_at = NOW()
         WHERE id = :categoryId AND user_id = :userId
         RETURNING id, is_archived`,
        { replacements: { categoryId: req.params.categoryId, userId: req.auth.userId } }
      );
      if (rows.length === 0) {
        return res.status(404).json(errorResponse('NOT_FOUND', 'Category not found', null, req.requestId));
      }
      return res.json(okResponse({ id: rows[0].id, archived: rows[0].is_archived }, { requestId: req.requestId }));
    } catch (err) {
      return next(err);
    }
  });

  return router;
}
