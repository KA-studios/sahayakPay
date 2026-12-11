import express from 'express';
import { okResponse, errorResponse } from '@sahayakpay/contracts';
import { syncPushSchema, updateConsentSchema } from '@sahayakpay/validation';

export function createGovernanceRouter({ sequelize, authenticate }) {
  const router = express.Router();

  router.get('/notifications', authenticate, async (req, res, next) => {
    try {
      const [rows] = await sequelize.query(
        `SELECT id, channel, title, body, status, read_at, created_at
         FROM notifications WHERE user_id = :userId ORDER BY created_at DESC LIMIT 30`,
        { replacements: { userId: req.auth.userId } }
      );
      return res.json(okResponse(rows, { requestId: req.requestId }));
    } catch (err) {
      return next(err);
    }
  });

  router.patch('/notifications/:id/read', authenticate, async (req, res, next) => {
    try {
      const [rows] = await sequelize.query(
        `UPDATE notifications SET status = 'READ', read_at = NOW()
         WHERE id = :id AND user_id = :userId RETURNING id, status, read_at`,
        { replacements: { id: req.params.id, userId: req.auth.userId } }
      );
      if (rows.length === 0) {
        return res.status(404).json(errorResponse('NOT_FOUND', 'Notification not found', null, req.requestId));
      }
      return res.json(okResponse(rows[0], { requestId: req.requestId }));
    } catch (err) {
      return next(err);
    }
  });

  router.get('/notification-preferences', authenticate, async (req, res, next) => {
    try {
      const [rows] = await sequelize.query(
        `SELECT channels FROM notification_preferences WHERE user_id = :userId`,
        { replacements: { userId: req.auth.userId } }
      );
      return res.json(
        okResponse(
          rows[0]?.channels ?? { IN_APP: true, PUSH: true, EMAIL: false, SMS: false },
          { requestId: req.requestId }
        )
      );
    } catch (err) {
      return next(err);
    }
  });

  router.put('/notification-preferences', authenticate, async (req, res, next) => {
    try {
      const [[row]] = await sequelize.query(
        `INSERT INTO notification_preferences (user_id, channels)
         VALUES (:userId, :channels::jsonb)
         ON CONFLICT (user_id) DO UPDATE SET channels = EXCLUDED.channels, updated_at = NOW()
         RETURNING channels`,
        { replacements: { userId: req.auth.userId, channels: JSON.stringify(req.body || {}) } }
      );
      return res.json(okResponse(row.channels, { requestId: req.requestId }));
    } catch (err) {
      return next(err);
    }
  });

  router.get('/consents', authenticate, async (req, res, next) => {
    try {
      const [rows] = await sequelize.query(
        `SELECT consent_type, granted, purpose, granted_at, revoked_at
         FROM user_consents WHERE user_id = :userId ORDER BY consent_type ASC`,
        { replacements: { userId: req.auth.userId } }
      );
      return res.json(okResponse(rows, { requestId: req.requestId }));
    } catch (err) {
      return next(err);
    }
  });

  router.put('/consents', authenticate, async (req, res, next) => {
    try {
      const parsed = updateConsentSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(422).json(errorResponse('VALIDATION_ERROR', 'Invalid consent payload', parsed.error.flatten(), req.requestId));
      }
      const { consentType, granted, purpose } = parsed.data;
      const [[row]] = await sequelize.query(
        `INSERT INTO user_consents (user_id, consent_type, granted, purpose, granted_at, revoked_at)
         VALUES (:userId, :consentType, :granted, :purpose,
                 CASE WHEN :granted THEN NOW() ELSE NULL END,
                 CASE WHEN NOT :granted THEN NOW() ELSE NULL END)
         ON CONFLICT (user_id, consent_type) DO UPDATE
           SET granted = EXCLUDED.granted,
               purpose = COALESCE(EXCLUDED.purpose, user_consents.purpose),
               granted_at = CASE WHEN EXCLUDED.granted THEN NOW() ELSE user_consents.granted_at END,
               revoked_at = CASE WHEN NOT EXCLUDED.granted THEN NOW() ELSE NULL END,
               updated_at = NOW()
         RETURNING consent_type, granted, granted_at, revoked_at`,
        { replacements: { userId: req.auth.userId, consentType, granted, purpose: purpose ?? null } }
      );
      return res.json(okResponse(row, { requestId: req.requestId }));
    } catch (err) {
      return next(err);
    }
  });

  router.post('/privacy/requests', authenticate, async (req, res, next) => {
    try {
      const requestType = req.body?.requestType === 'DELETE' ? 'DELETE' : 'EXPORT';
      const [[row]] = await sequelize.query(
        `INSERT INTO privacy_requests (user_id, request_type) VALUES (:userId, :requestType)
         RETURNING id, request_type, status, created_at`,
        { replacements: { userId: req.auth.userId, requestType } }
      );
      return res.status(201).json(okResponse(row, { requestId: req.requestId }));
    } catch (err) {
      return next(err);
    }
  });

  // Optimistic locking offline sync push using baseVersion
  router.post('/sync/push', authenticate, async (req, res, next) => {
    try {
      const parsed = syncPushSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(422).json(errorResponse('VALIDATION_ERROR', 'Invalid sync payload', parsed.error.flatten(), req.requestId));
      }

      const results = [];
      for (const m of parsed.data.mutations) {
        const [rows] = await sequelize.query(
          `SELECT version FROM ${m.entity} WHERE id = :id AND user_id = :userId`,
          { replacements: { id: m.id, userId: req.auth.userId } }
        );
        if (rows.length === 0) {
          results.push({ id: m.id, status: 'NOT_FOUND' });
        } else if (rows[0].version !== m.baseVersion) {
          results.push({ id: m.id, status: 'CONFLICT', serverVersion: rows[0].version });
        } else {
          results.push({ id: m.id, status: 'ACCEPTED', nextVersion: rows[0].version + 1 });
        }
      }

      return res.json(okResponse({ results }, { requestId: req.requestId }));
    } catch (err) {
      return next(err);
    }
  });

  return router;
}
