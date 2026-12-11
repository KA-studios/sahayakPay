import express from 'express';
import { okResponse } from '@sahayakpay/contracts';
import { computeSafeToSpend } from './afre.js';

export function createIntelligenceRouter({ sequelize, authenticate }) {
  const router = express.Router();

  router.get('/intelligence/safe-to-spend', authenticate, async (req, res, next) => {
    try {
      const userId = req.auth.userId;

      const [[balRow]] = await sequelize.query(
        `SELECT COALESCE(SUM(ab.balance_paise), 0) AS liquid_paise
         FROM ledger_accounts la
         JOIN account_balances ab ON ab.ledger_account_id = la.id
         WHERE la.user_id = :userId AND la.account_class = 'ASSET'`,
        { replacements: { userId } }
      );

      const [[obRow]] = await sequelize.query(
        `SELECT COALESCE(SUM(amount_paise), 0) AS obligations_paise
         FROM obligation_occurrences
         WHERE user_id = :userId AND status = 'PENDING' AND due_date <= (CURRENT_DATE + INTERVAL '7 days')`,
        { replacements: { userId } }
      );

      const [[envRow]] = await sequelize.query(
        `SELECT COALESCE(SUM(balance_paise), 0) AS reserves_paise
         FROM savings_envelopes
         WHERE user_id = :userId AND is_protected = TRUE`,
        { replacements: { userId } }
      );

      const liquidBalancePaise = String(balRow.liquid_paise);
      const upcomingObligationsPaise = String(obRow.obligations_paise);
      const protectedReservesPaise = String(envRow.reserves_paise);

      const { safeToSpendPaise, shortfallPaise } = computeSafeToSpend({
        liquidBalancePaise,
        upcomingObligationsPaise,
        protectedReservesPaise,
      });

      const stressLevel = BigInt(shortfallPaise) > 0n ? 'HIGH' : BigInt(safeToSpendPaise) < 50000n ? 'MODERATE' : 'LOW';

      await sequelize.query(
        `INSERT INTO financial_snapshots (
           user_id, liquid_balance_paise, upcoming_obligations_paise,
           protected_reserves_paise, safe_to_spend_paise, shortfall_paise, stress_level
         ) VALUES (:userId, :liquid, :obligations, :reserves, :safe, :shortfall, :stressLevel)`,
        {
          replacements: {
            userId,
            liquid: liquidBalancePaise,
            obligations: upcomingObligationsPaise,
            reserves: protectedReservesPaise,
            safe: safeToSpendPaise,
            shortfall: shortfallPaise,
            stressLevel,
          },
        }
      );

      return res.json(
        okResponse(
          {
            liquidBalancePaise,
            upcomingObligationsPaise,
            protectedReservesPaise,
            safeToSpendPaise,
            shortfallPaise,
            stressLevel,
          },
          { requestId: req.requestId }
        )
      );
    } catch (err) {
      return next(err);
    }
  });

  router.get('/intelligence/overview', authenticate, async (req, res, next) => {
    try {
      const [snapshots] = await sequelize.query(
        `SELECT id, liquid_balance_paise, safe_to_spend_paise, shortfall_paise, stress_level, snapshot_date
         FROM financial_snapshots WHERE user_id = :userId ORDER BY created_at DESC LIMIT 7`,
        { replacements: { userId: req.auth.userId } }
      );
      const [recommendations] = await sequelize.query(
        `SELECT id, recommendation_type, title, explanation, suggested_amount_paise, status
         FROM financial_recommendations WHERE user_id = :userId AND status = 'ACTIVE' ORDER BY created_at DESC LIMIT 5`,
        { replacements: { userId: req.auth.userId } }
      );
      return res.json(
        okResponse(
          {
            snapshots: snapshots.map((s) => ({
              id: s.id,
              liquidBalancePaise: String(s.liquid_balance_paise),
              safeToSpendPaise: String(s.safe_to_spend_paise),
              shortfallPaise: String(s.shortfall_paise),
              stressLevel: s.stress_level,
              snapshotDate: s.snapshot_date,
            })),
            recommendations: recommendations.map((r) => ({
              id: r.id,
              recommendationType: r.recommendation_type,
              title: r.title,
              explanation: r.explanation,
              suggestedAmountPaise: r.suggested_amount_paise ? String(r.suggested_amount_paise) : null,
              status: r.status,
            })),
          },
          { requestId: req.requestId }
        )
      );
    } catch (err) {
      return next(err);
    }
  });

  return router;
}
