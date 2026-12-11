import express from 'express';
import { okResponse, errorResponse } from '@sahayakpay/contracts';
import { createTransactionSchema, reverseTransactionSchema } from '@sahayakpay/validation';
import {
  createLedgerTransaction,
  getWalletSummary,
  reverseLedgerTransaction,
} from '../ledger/ledger.service.js';

export function createWalletRouter({ sequelize, authenticate }) {
  const router = express.Router();

  router.get('/wallet', authenticate, async (req, res, next) => {
    try {
      const data = await getWalletSummary({ sequelize, userId: req.auth.userId });
      return res.json(okResponse(data, { requestId: req.requestId }));
    } catch (err) {
      return next(err);
    }
  });

  router.get('/transactions', authenticate, async (req, res, next) => {
    try {
      const limit = Math.min(Math.max(Number(req.query.limit) || 20, 1), 100);
      const [rows] = await sequelize.query(
        `SELECT id, type, status, source, amount_paise, currency, merchant_name, note, version, created_at
         FROM transactions
         WHERE user_id = :userId
         ORDER BY created_at DESC
         LIMIT :limit`,
        { replacements: { userId: req.auth.userId, limit } }
      );
      return res.json(
        okResponse(
          rows.map((r) => ({
            id: r.id,
            type: r.type,
            status: r.status,
            source: r.source,
            amountPaise: String(r.amount_paise),
            currency: r.currency,
            merchantName: r.merchant_name,
            note: r.note,
            version: r.version,
            createdAt: r.created_at,
          })),
          { requestId: req.requestId, hasMore: rows.length === limit }
        )
      );
    } catch (err) {
      return next(err);
    }
  });

  router.post('/transactions', authenticate, async (req, res, next) => {
    try {
      const parsed = createTransactionSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(422).json(errorResponse('VALIDATION_ERROR', 'Invalid transaction payload', parsed.error.flatten(), req.requestId));
      }
      const idempotencyKey = req.headers['idempotency-key'];
      const result = await createLedgerTransaction({
        sequelize,
        userId: req.auth.userId,
        idempotencyKey: typeof idempotencyKey === 'string' ? idempotencyKey : null,
        payload: parsed.data,
      });
      return res.status(result.statusCode).json(okResponse(result.body, { requestId: req.requestId, replayed: result.replayed }));
    } catch (err) {
      return next(err);
    }
  });

  router.post('/transactions/:transactionId/reverse', authenticate, async (req, res, next) => {
    try {
      const parsed = reverseTransactionSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(422).json(errorResponse('VALIDATION_ERROR', 'Invalid reversal payload', parsed.error.flatten(), req.requestId));
      }
      const data = await reverseLedgerTransaction({
        sequelize,
        userId: req.auth.userId,
        transactionId: req.params.transactionId,
        reason: parsed.data.reason,
      });
      return res.status(201).json(okResponse(data, { requestId: req.requestId }));
    } catch (err) {
      return next(err);
    }
  });

  return router;
}
