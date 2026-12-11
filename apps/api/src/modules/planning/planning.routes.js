import crypto from 'node:crypto';
import express from 'express';
import { okResponse, errorResponse } from '@sahayakpay/contracts';
import {
  contributeGoalSchema,
  createBudgetSchema,
  createEnvelopeSchema,
  createObligationSchema,
  createSavingsGoalSchema,
  paiseStringSchema,
} from '@sahayakpay/validation';
import { allocateByBasisPoints, parsePaise } from '../ledger/money.js';

export function createPlanningRouter({ sequelize, authenticate }) {
  const router = express.Router();

  router.get('/budgets', authenticate, async (req, res, next) => {
    try {
      const [rows] = await sequelize.query(
        `SELECT id, category_id, period_type, limit_paise, spent_paise, starts_at, ends_at, version
         FROM budgets WHERE user_id = :userId ORDER BY created_at DESC`,
        { replacements: { userId: req.auth.userId } }
      );
      return res.json(
        okResponse(
          rows.map((b) => ({
            id: b.id,
            categoryId: b.category_id,
            periodType: b.period_type,
            limitPaise: String(b.limit_paise),
            spentPaise: String(b.spent_paise),
            startsAt: b.starts_at,
            endsAt: b.ends_at,
            version: b.version,
          })),
          { requestId: req.requestId }
        )
      );
    } catch (err) {
      return next(err);
    }
  });

  router.post('/budgets', authenticate, async (req, res, next) => {
    try {
      const parsed = createBudgetSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(422).json(errorResponse('VALIDATION_ERROR', 'Invalid budget payload', parsed.error.flatten(), req.requestId));
      }
      const [[created]] = await sequelize.query(
        `INSERT INTO budgets (user_id, category_id, period_type, limit_paise, starts_at, ends_at)
         VALUES (:userId, :categoryId, :periodType, :limitPaise, :startsAt, :endsAt)
         RETURNING id, period_type, limit_paise, spent_paise, version`,
        {
          replacements: {
            userId: req.auth.userId,
            categoryId: parsed.data.categoryId ?? null,
            periodType: parsed.data.periodType,
            limitPaise: parsed.data.limitPaise,
            startsAt: parsed.data.startsAt,
            endsAt: parsed.data.endsAt,
          },
        }
      );
      return res.status(201).json(
        okResponse(
          {
            id: created.id,
            periodType: created.period_type,
            limitPaise: String(created.limit_paise),
            spentPaise: String(created.spent_paise),
            version: created.version,
          },
          { requestId: req.requestId }
        )
      );
    } catch (err) {
      return next(err);
    }
  });

  router.get('/savings-goals', authenticate, async (req, res, next) => {
    try {
      const [rows] = await sequelize.query(
        `SELECT id, name, target_paise, current_paise, target_date, status, version
         FROM savings_goals WHERE user_id = :userId ORDER BY created_at DESC`,
        { replacements: { userId: req.auth.userId } }
      );
      return res.json(
        okResponse(
          rows.map((g) => ({
            id: g.id,
            name: g.name,
            targetPaise: String(g.target_paise),
            currentPaise: String(g.current_paise),
            targetDate: g.target_date,
            status: g.status,
            version: g.version,
          })),
          { requestId: req.requestId }
        )
      );
    } catch (err) {
      return next(err);
    }
  });

  router.post('/savings-goals', authenticate, async (req, res, next) => {
    try {
      const parsed = createSavingsGoalSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(422).json(errorResponse('VALIDATION_ERROR', 'Invalid savings goal payload', parsed.error.flatten(), req.requestId));
      }
      const [[created]] = await sequelize.query(
        `INSERT INTO savings_goals (user_id, name, target_paise, target_date)
         VALUES (:userId, :name, :targetPaise, :targetDate)
         RETURNING id, name, target_paise, current_paise, status, version`,
        {
          replacements: {
            userId: req.auth.userId,
            name: parsed.data.name,
            targetPaise: parsed.data.targetPaise,
            targetDate: parsed.data.targetDate ?? null,
          },
        }
      );
      return res.status(201).json(
        okResponse(
          {
            id: created.id,
            name: created.name,
            targetPaise: String(created.target_paise),
            currentPaise: String(created.current_paise),
            status: created.status,
            version: created.version,
          },
          { requestId: req.requestId }
        )
      );
    } catch (err) {
      return next(err);
    }
  });

  router.post('/savings-goals/:goalId/contribute', authenticate, async (req, res, next) => {
    try {
      const parsed = contributeGoalSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(422).json(errorResponse('VALIDATION_ERROR', 'Invalid contribution', parsed.error.flatten(), req.requestId));
      }
      const [rows] = await sequelize.query(
        `UPDATE savings_goals
         SET current_paise = current_paise + :amountPaise,
             status = CASE WHEN current_paise + :amountPaise >= target_paise THEN 'COMPLETED' ELSE status END,
             version = version + 1,
             updated_at = NOW()
         WHERE id = :goalId AND user_id = :userId
         RETURNING id, name, target_paise, current_paise, status, version`,
        {
          replacements: {
            goalId: req.params.goalId,
            userId: req.auth.userId,
            amountPaise: parsed.data.amountPaise,
          },
        }
      );
      if (rows.length === 0) {
        return res.status(404).json(errorResponse('NOT_FOUND', 'Savings goal not found', null, req.requestId));
      }
      const g = rows[0];
      return res.json(
        okResponse(
          {
            id: g.id,
            name: g.name,
            targetPaise: String(g.target_paise),
            currentPaise: String(g.current_paise),
            status: g.status,
            version: g.version,
          },
          { requestId: req.requestId }
        )
      );
    } catch (err) {
      return next(err);
    }
  });

  router.get('/savings-envelopes', authenticate, async (req, res, next) => {
    try {
      const [rows] = await sequelize.query(
        `SELECT id, name, envelope_type, allocation_bps, balance_paise, is_protected, version
         FROM savings_envelopes WHERE user_id = :userId ORDER BY allocation_bps DESC`,
        { replacements: { userId: req.auth.userId } }
      );
      return res.json(
        okResponse(
          rows.map((e) => ({
            id: e.id,
            name: e.name,
            envelopeType: e.envelope_type,
            allocationBps: e.allocation_bps,
            balancePaise: String(e.balance_paise),
            isProtected: e.is_protected,
            version: e.version,
          })),
          { requestId: req.requestId }
        )
      );
    } catch (err) {
      return next(err);
    }
  });

  router.post('/savings-envelopes', authenticate, async (req, res, next) => {
    try {
      const parsed = createEnvelopeSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(422).json(errorResponse('VALIDATION_ERROR', 'Invalid envelope payload', parsed.error.flatten(), req.requestId));
      }
      const [[created]] = await sequelize.query(
        `INSERT INTO savings_envelopes (user_id, name, envelope_type, allocation_bps, is_protected)
         VALUES (:userId, :name, :envelopeType, :allocationBps, :isProtected)
         RETURNING id, name, envelope_type, allocation_bps, balance_paise, is_protected, version`,
        {
          replacements: {
            userId: req.auth.userId,
            name: parsed.data.name,
            envelopeType: parsed.data.envelopeType,
            allocationBps: parsed.data.allocationBps,
            isProtected: parsed.data.isProtected,
          },
        }
      );
      return res.status(201).json(
        okResponse(
          {
            id: created.id,
            name: created.name,
            envelopeType: created.envelope_type,
            allocationBps: created.allocation_bps,
            balancePaise: String(created.balance_paise),
            isProtected: created.is_protected,
            version: created.version,
          },
          { requestId: req.requestId }
        )
      );
    } catch (err) {
      return next(err);
    }
  });

  router.post('/savings-envelopes/auto-split', authenticate, async (req, res, next) => {
    try {
      const parsed = paiseStringSchema.safeParse(req.body?.amountPaise);
      if (!parsed.success || parsePaise(parsed.data) <= 0n) {
        return res.status(422).json(errorResponse('VALIDATION_ERROR', 'Valid positive amountPaise required', null, req.requestId));
      }
      const totalPaise = parsed.data;
      const result = await sequelize.transaction(async (transaction) => {
        const [envelopes] = await sequelize.query(
          `SELECT id, name, allocation_bps FROM savings_envelopes
           WHERE user_id = :userId AND allocation_bps > 0
           ORDER BY allocation_bps DESC FOR UPDATE`,
          { replacements: { userId: req.auth.userId }, transaction }
        );

        const sumBps = envelopes.reduce((s, e) => s + e.allocation_bps, 0);
        if (envelopes.length === 0 || sumBps !== 10000) {
          const err = new Error('Envelope allocation_bps must sum to 10000 before auto-splitting');
          err.statusCode = 409;
          err.code = 'INVALID_ALLOCATION_WEIGHTS';
          throw err;
        }

        const shares = allocateByBasisPoints(totalPaise, envelopes.map((e) => e.allocation_bps));
        const breakdown = [];
        for (let i = 0; i < envelopes.length; i += 1) {
          const env = envelopes[i];
          const share = shares[i];
          await sequelize.query(
            `UPDATE savings_envelopes SET balance_paise = balance_paise + :share, version = version + 1, updated_at = NOW()
             WHERE id = :id`,
            { replacements: { id: env.id, share }, transaction }
          );
          await sequelize.query(
            `INSERT INTO envelope_movements (user_id, envelope_id, movement_type, amount_paise, idempotency_key)
             VALUES (:userId, :envelopeId, 'RESERVE', :share, :idemKey)`,
            {
              replacements: {
                userId: req.auth.userId,
                envelopeId: env.id,
                share,
                idemKey: `split:${crypto.randomUUID()}`,
              },
              transaction,
            }
          );
          breakdown.push({ envelopeId: env.id, name: env.name, allocatedPaise: share });
        }
        return breakdown;
      });
      return res.status(201).json(okResponse({ totalPaise, allocations: result }, { requestId: req.requestId }));
    } catch (err) {
      return next(err);
    }
  });

  router.get('/obligations', authenticate, async (req, res, next) => {
    try {
      const [rows] = await sequelize.query(
        `SELECT id, title, amount_paise, cadence, next_due_date, auto_reserve, status, version
         FROM recurring_obligations WHERE user_id = :userId ORDER BY next_due_date ASC`,
        { replacements: { userId: req.auth.userId } }
      );
      return res.json(
        okResponse(
          rows.map((o) => ({
            id: o.id,
            title: o.title,
            amountPaise: String(o.amount_paise),
            cadence: o.cadence,
            nextDueDate: o.next_due_date,
            autoReserve: o.auto_reserve,
            status: o.status,
            version: o.version,
          })),
          { requestId: req.requestId }
        )
      );
    } catch (err) {
      return next(err);
    }
  });

  router.post('/obligations', authenticate, async (req, res, next) => {
    try {
      const parsed = createObligationSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(422).json(errorResponse('VALIDATION_ERROR', 'Invalid obligation payload', parsed.error.flatten(), req.requestId));
      }
      const data = await sequelize.transaction(async (transaction) => {
        const [[ob]] = await sequelize.query(
          `INSERT INTO recurring_obligations (user_id, title, amount_paise, cadence, next_due_date, auto_reserve)
           VALUES (:userId, :title, :amountPaise, :cadence, :nextDueDate, :autoReserve)
           RETURNING id, title, amount_paise, cadence, next_due_date, auto_reserve, version`,
          {
            replacements: {
              userId: req.auth.userId,
              title: parsed.data.title,
              amountPaise: parsed.data.amountPaise,
              cadence: parsed.data.cadence,
              nextDueDate: parsed.data.nextDueDate,
              autoReserve: parsed.data.autoReserve,
            },
            transaction,
          }
        );
        const [[occ]] = await sequelize.query(
          `INSERT INTO obligation_occurrences (obligation_id, user_id, due_date, amount_paise)
           VALUES (:obligationId, :userId, :dueDate, :amountPaise)
           RETURNING id, status, due_date`,
          {
            replacements: {
              obligationId: ob.id,
              userId: req.auth.userId,
              dueDate: ob.next_due_date,
              amountPaise: ob.amount_paise,
            },
            transaction,
          }
        );
        return {
          id: ob.id,
          title: ob.title,
          amountPaise: String(ob.amount_paise),
          cadence: ob.cadence,
          nextDueDate: ob.next_due_date,
          nextOccurrenceId: occ.id,
        };
      });
      return res.status(201).json(okResponse(data, { requestId: req.requestId }));
    } catch (err) {
      return next(err);
    }
  });

  router.post('/obligations/:obligationId/occurrences/:occurrenceId/settle', authenticate, async (req, res, next) => {
    try {
      const [rows] = await sequelize.query(
        `UPDATE obligation_occurrences
         SET status = 'PAID', settled_at = NOW(), updated_at = NOW()
         WHERE id = :occurrenceId AND obligation_id = :obligationId AND user_id = :userId AND status = 'PENDING'
         RETURNING id, status, settled_at`,
        { replacements: { occurrenceId: req.params.occurrenceId, obligationId: req.params.obligationId, userId: req.auth.userId } }
      );
      if (rows.length === 0) {
        return res.status(404).json(errorResponse('NOT_FOUND', 'Pending obligation occurrence not found', null, req.requestId));
      }
      return res.json(okResponse(rows[0], { requestId: req.requestId }));
    } catch (err) {
      return next(err);
    }
  });

  // Reconciled endpoint per ARCHITECTURE_DECISIONS.md
  router.post('/obligations/:obligationId/occurrences/:occurrenceId/skip', authenticate, async (req, res, next) => {
    try {
      const [rows] = await sequelize.query(
        `UPDATE obligation_occurrences
         SET status = 'SKIPPED', updated_at = NOW()
         WHERE id = :occurrenceId AND obligation_id = :obligationId AND user_id = :userId AND status = 'PENDING'
         RETURNING id, status`,
        { replacements: { occurrenceId: req.params.occurrenceId, obligationId: req.params.obligationId, userId: req.auth.userId } }
      );
      if (rows.length === 0) {
        return res.status(404).json(errorResponse('NOT_FOUND', 'Pending obligation occurrence not found', null, req.requestId));
      }
      return res.json(okResponse(rows[0], { requestId: req.requestId }));
    } catch (err) {
      return next(err);
    }
  });

  return router;
}
