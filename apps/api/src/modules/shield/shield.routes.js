import crypto from 'node:crypto';
import express from 'express';
import { okResponse, errorResponse, RISK_DECISIONS } from '@sahayakpay/contracts';
import {
  createTrustedContactSchema,
  evaluateRiskSchema,
  guardianDecisionSchema,
} from '@sahayakpay/validation';
import { parsePaise } from '../ledger/money.js';

function encryptPii(plaintext, base64Key) {
  const key = Buffer.from(base64Key || 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=', 'base64').subarray(0, 32);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key.length === 32 ? key : crypto.createHash('sha256').update(String(base64Key)).digest(), iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([iv, tag, encrypted]);
}

export function createShieldRouter({ sequelize, env, authenticate }) {
  const router = express.Router();

  router.post('/shield/trusted-contacts', authenticate, async (req, res, next) => {
    try {
      const parsed = createTrustedContactSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(422).json(errorResponse('VALIDATION_ERROR', 'Invalid trusted contact payload', parsed.error.flatten(), req.requestId));
      }
      const encrypted = encryptPii(parsed.data.phoneOrEmail, process.env.DATA_ENCRYPTION_KEY || env.JWT_ACCESS_SECRET);
      const keyVersion = Number(process.env.DATA_ENCRYPTION_KEY_VERSION || 1);

      const [[created]] = await sequelize.query(
        `INSERT INTO trusted_contacts (user_id, display_name, relationship, encrypted_contact_details, key_version, is_verified)
         VALUES (:userId, :displayName, :relationship, :encrypted, :keyVersion, TRUE)
         RETURNING id, display_name, relationship, is_verified`,
        {
          replacements: {
            userId: req.auth.userId,
            displayName: parsed.data.displayName,
            relationship: parsed.data.relationship ?? null,
            encrypted,
            keyVersion,
          },
        }
      );
      return res.status(201).json(okResponse(created, { requestId: req.requestId }));
    } catch (err) {
      return next(err);
    }
  });

  router.post('/shield/evaluate', authenticate, async (req, res, next) => {
    try {
      const parsed = evaluateRiskSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(422).json(errorResponse('VALIDATION_ERROR', 'Invalid risk evaluation payload', parsed.error.flatten(), req.requestId));
      }

      const amount = parsePaise(parsed.data.amountPaise);
      const usual = parsePaise(parsed.data.usualDailySpendPaise);
      const reasons = [];
      let score = 10;

      if (parsed.data.isActiveUnknownCall) {
        score += 45;
        reasons.push('Active phone call with unknown number during payment');
      }
      if (parsed.data.isFirstTimeRecipient) {
        score += 20;
        reasons.push('First-time recipient — never paid before');
      }
      if (usual > 0n && amount > usual * 3n) {
        score += 20;
        reasons.push('Amount is more than 3x your usual daily spend');
      }
      score = Math.min(score, 100);

      let decision = RISK_DECISIONS.ALLOW;
      let guardianStatus = 'NONE';
      if (score >= 75) {
        decision = RISK_DECISIONS.REVIEW;
        guardianStatus = 'PENDING_GUARDIAN';
      } else if (score >= 50) {
        decision = RISK_DECISIONS.VERIFY;
      } else if (score >= 30) {
        decision = RISK_DECISIONS.WARN;
      }

      const [guardians] = await sequelize.query(
        `SELECT id FROM trusted_contacts WHERE user_id = :userId AND is_verified = TRUE LIMIT 1`,
        { replacements: { userId: req.auth.userId } }
      );

      const [[assessment]] = await sequelize.query(
        `INSERT INTO risk_assessments (
           user_id, risk_score, decision, guardian_status, trusted_contact_id, reasons, expires_at
         ) VALUES (
           :userId, :score, :decision, :guardianStatus, :trustedContactId, :reasons::jsonb, NOW() + INTERVAL '15 minutes'
         )
         RETURNING id, risk_score, decision, guardian_status, reasons, expires_at`,
        {
          replacements: {
            userId: req.auth.userId,
            score,
            decision,
            guardianStatus,
            trustedContactId: guardians[0]?.id ?? null,
            reasons: JSON.stringify(reasons),
          },
        }
      );

      if (score >= 50) {
        await sequelize.query(
          `INSERT INTO fraud_alerts (user_id, risk_assessment_id, summary)
           VALUES (:userId, :assessmentId, :summary)`,
          {
            replacements: {
              userId: req.auth.userId,
              assessmentId: assessment.id,
              summary: reasons[0] || 'High-risk payment flagged by Sahayak Shield',
            },
          }
        );
      }

      return res.status(201).json(
        okResponse(
          {
            id: assessment.id,
            riskScore: assessment.risk_score,
            decision: assessment.decision,
            guardianStatus: assessment.guardian_status,
            reasons: assessment.reasons,
            expiresAt: assessment.expires_at,
          },
          { requestId: req.requestId }
        )
      );
    } catch (err) {
      return next(err);
    }
  });

  router.get('/shield/alerts', authenticate, async (req, res, next) => {
    try {
      const [rows] = await sequelize.query(
        `SELECT fa.id, fa.status, fa.summary, ra.risk_score, ra.decision, ra.guardian_status, fa.created_at
         FROM fraud_alerts fa
         JOIN risk_assessments ra ON ra.id = fa.risk_assessment_id
         WHERE fa.user_id = :userId
         ORDER BY fa.created_at DESC LIMIT 20`,
        { replacements: { userId: req.auth.userId } }
      );
      return res.json(okResponse(rows, { requestId: req.requestId }));
    } catch (err) {
      return next(err);
    }
  });

  // Trusted Guardian async state machine: PENDING_GUARDIAN -> APPROVED / REJECTED / EXPIRED
  router.post('/shield/guardian/:assessmentId/decide', authenticate, async (req, res, next) => {
    try {
      const parsed = guardianDecisionSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(422).json(errorResponse('VALIDATION_ERROR', 'Invalid guardian decision', parsed.error.flatten(), req.requestId));
      }

      const [rows] = await sequelize.query(
        `SELECT id, guardian_status, expires_at FROM risk_assessments
         WHERE id = :id AND user_id = :userId`,
        { replacements: { id: req.params.assessmentId, userId: req.auth.userId } }
      );
      if (rows.length === 0) {
        return res.status(404).json(errorResponse('NOT_FOUND', 'Risk assessment not found', null, req.requestId));
      }
      const current = rows[0];
      if (current.guardian_status !== 'PENDING_GUARDIAN') {
        return res.status(409).json(errorResponse('INVALID_STATE', 'Assessment is not pending guardian review', null, req.requestId));
      }
      if (current.expires_at && new Date(current.expires_at) <= new Date()) {
        await sequelize.query(`UPDATE risk_assessments SET guardian_status = 'EXPIRED', updated_at = NOW() WHERE id = :id`, {
          replacements: { id: current.id },
        });
        return res.status(409).json(errorResponse('GUARDIAN_REVIEW_EXPIRED', 'Guardian review window expired', null, req.requestId));
      }

      const [[updated]] = await sequelize.query(
        `UPDATE risk_assessments SET guardian_status = :decision, updated_at = NOW()
         WHERE id = :id RETURNING id, guardian_status`,
        { replacements: { id: current.id, decision: parsed.data.decision } }
      );

      await sequelize.query(
        `UPDATE fraud_alerts SET status = :alertStatus, updated_at = NOW() WHERE risk_assessment_id = :id`,
        {
          replacements: {
            id: current.id,
            alertStatus: parsed.data.decision === 'APPROVED' ? 'RESOLVED_APPROVED' : 'BLOCKED',
          },
        }
      );

      return res.json(okResponse({ id: updated.id, guardianStatus: updated.guardian_status }, { requestId: req.requestId }));
    } catch (err) {
      return next(err);
    }
  });

  return router;
}
