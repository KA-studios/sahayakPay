import crypto from 'node:crypto';
import express from 'express';
import { okResponse, errorResponse } from '@sahayakpay/contracts';
import { simulateAffordabilitySchema } from '@sahayakpay/validation';
import { parsePaise } from '../ledger/money.js';

export function createCreditRouter({ sequelize, authenticate }) {
  const router = express.Router();

  router.get('/credit/passport', authenticate, async (req, res, next) => {
    try {
      const userId = req.auth.userId;

      const [[stats]] = await sequelize.query(
        `SELECT COUNT(DISTINCT DATE(created_at))::int AS active_days,
                COALESCE(SUM(CASE WHEN type = 'INCOME' THEN amount_paise ELSE 0 END), 0) AS total_income_paise
         FROM transactions
         WHERE user_id = :userId AND status = 'POSTED' AND created_at >= NOW() - INTERVAL '90 days'`,
        { replacements: { userId } }
      );

      const [[missed]] = await sequelize.query(
        `SELECT COUNT(*)::int AS overdue_count FROM obligation_occurrences
         WHERE user_id = :userId AND status = 'PENDING' AND due_date < CURRENT_DATE`,
        { replacements: { userId } }
      );

      const activeDays = stats.active_days;
      const resilienceScore = Math.min(100, 40 + activeDays * 2 - missed.overdue_count * 10);
      const consistencyTier = resilienceScore >= 75 ? 'STRONG' : resilienceScore >= 50 ? 'STEADY' : 'BUILDING';
      const avgDailyNetPaise = activeDays > 0 ? (BigInt(stats.total_income_paise) / BigInt(activeDays)).toString() : '0';

      const metrics = {
        activeDays90d: activeDays,
        avgDailyNetPaise,
        missedObligations: missed.overdue_count,
      };

      const [[profile]] = await sequelize.query(
        `INSERT INTO credit_profiles (user_id, resilience_score, consistency_tier, metrics)
         VALUES (:userId, :score, :tier, :metrics::jsonb)
         ON CONFLICT (user_id) DO UPDATE
           SET resilience_score = EXCLUDED.resilience_score,
               consistency_tier = EXCLUDED.consistency_tier,
               metrics = EXCLUDED.metrics,
               updated_at = NOW()
         RETURNING id, resilience_score, consistency_tier, metrics`,
        {
          replacements: {
            userId,
            score: resilienceScore,
            tier: consistencyTier,
            metrics: JSON.stringify(metrics),
          },
        }
      );

      return res.json(
        okResponse(
          {
            profileId: profile.id,
            resilienceScore: profile.resilience_score,
            consistencyTier: profile.consistency_tier,
            metrics: profile.metrics,
            indicativeOnly: true,
          },
          { requestId: req.requestId }
        )
      );
    } catch (err) {
      return next(err);
    }
  });

  router.post('/credit/passport/share', authenticate, async (req, res, next) => {
    try {
      const userId = req.auth.userId;
      const [consents] = await sequelize.query(
        `SELECT granted FROM user_consents WHERE user_id = :userId AND consent_type = 'CREDIT_PROFILE_SHARING'`,
        { replacements: { userId } }
      );
      if (!consents[0]?.granted) {
        return res.status(403).json(errorResponse('CONSENT_REQUIRED', 'CREDIT_PROFILE_SHARING consent is required', null, req.requestId));
      }

      const [profiles] = await sequelize.query(
        `SELECT id, resilience_score, consistency_tier, metrics FROM credit_profiles WHERE user_id = :userId`,
        { replacements: { userId } }
      );
      if (profiles.length === 0) {
        return res.status(404).json(errorResponse('NOT_FOUND', 'Generate Credit Passport first', null, req.requestId));
      }

      const rawToken = crypto.randomBytes(32).toString('base64url');
      const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');

      const [[passport]] = await sequelize.query(
        `INSERT INTO credit_passports (user_id, credit_profile_id, passport_token_hash, claims, expires_at)
         VALUES (:userId, :profileId, :tokenHash, :claims::jsonb, NOW() + INTERVAL '7 days')
         RETURNING id, expires_at`,
        {
          replacements: {
            userId,
            profileId: profiles[0].id,
            tokenHash,
            claims: JSON.stringify({
              resilienceScore: profiles[0].resilience_score,
              consistencyTier: profiles[0].consistency_tier,
              metrics: profiles[0].metrics,
            }),
          },
        }
      );

      return res.status(201).json(
        okResponse(
          {
            passportId: passport.id,
            shareToken: rawToken,
            expiresAt: passport.expires_at,
          },
          { requestId: req.requestId }
        )
      );
    } catch (err) {
      return next(err);
    }
  });

  router.post('/credit/affordability/simulate', authenticate, async (req, res, next) => {
    try {
      const parsed = simulateAffordabilitySchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(422).json(errorResponse('VALIDATION_ERROR', 'Invalid simulation payload', parsed.error.flatten(), req.requestId));
      }

      const principal = parsePaise(parsed.data.principalPaise);
      const fees = parsePaise(parsed.data.optionalFeesPaise);
      const avgDailyNet = parsePaise(parsed.data.avgDailyNetPaise);
      const rateBps = BigInt(parsed.data.repaymentRateBps);
      const annualRateBps = BigInt(Math.round(parsed.data.annualInterestRatePercent * 100));

      // Deterministic 90-day indicative revenue-linked calculation in integer paise
      const estimatedInterest = (principal * annualRateBps * 90n) / (10000n * 365n);
      const totalRepayment = principal + estimatedInterest + fees;
      const estimatedDailyDeduction = (avgDailyNet * rateBps) / 10000n;
      const estimatedDisposableIncome = avgDailyNet > estimatedDailyDeduction ? avgDailyNet - estimatedDailyDeduction : 0n;

      const [[saved]] = await sequelize.query(
        `INSERT INTO affordability_simulations (
           user_id, principal_paise, repayment_rate_bps, annual_interest_rate_percent,
           optional_fees_paise, estimated_emi_paise, estimated_total_interest_paise,
           estimated_total_repayment_paise, estimated_disposable_income_paise, assumptions
         ) VALUES (
           :userId, :principal, :rateBps, :annualPct, :fees, :dailyDeduction,
           :interest, :totalRepayment, :disposable, :assumptions::jsonb
         )
         RETURNING id`,
        {
          replacements: {
            userId: req.auth.userId,
            principal: principal.toString(),
            rateBps: parsed.data.repaymentRateBps,
            annualPct: parsed.data.annualInterestRatePercent,
            fees: fees.toString(),
            dailyDeduction: estimatedDailyDeduction.toString(),
            interest: estimatedInterest.toString(),
            totalRepayment: totalRepayment.toString(),
            disposable: estimatedDisposableIncome.toString(),
            assumptions: JSON.stringify({ zeroIncomeDayDeductionPaise: '0', indicativeOnly: true }),
          },
        }
      );

      return res.status(201).json(
        okResponse(
          {
            id: saved.id,
            principalPaise: principal.toString(),
            optionalFeesPaise: fees.toString(),
            annualInterestRatePercent: parsed.data.annualInterestRatePercent,
            estimatedDailyDeductionPaise: estimatedDailyDeduction.toString(),
            estimatedTotalInterestPaise: estimatedInterest.toString(),
            estimatedTotalRepaymentPaise: totalRepayment.toString(),
            estimatedDisposableIncomePaise: estimatedDisposableIncome.toString(),
            zeroIncomeDayProtection: true,
            indicativeOnly: true,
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
