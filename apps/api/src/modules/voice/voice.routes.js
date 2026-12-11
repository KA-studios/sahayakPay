import express from 'express';
import { okResponse, errorResponse, VOICE_INTENTS } from '@sahayakpay/contracts';
import {
  createVoiceSessionSchema,
  extractVoiceIntentSchema,
  patchVoiceIntentSchema,
  transcribeVoiceSchema,
} from '@sahayakpay/validation';
import { createLedgerTransaction } from '../ledger/ledger.service.js';

/**
 * Fallback deterministic parser when FastAPI AI service is offline in local/free-tier mode.
 * Extracts INR amounts and maps common EN/HI keywords to canonical VOICE_INTENTS.
 */
function parseTranscriptFallback(transcript) {
  const lower = transcript.toLowerCase();
  const numMatch = transcript.replace(/,/g, '').match(/(\d+(?:\.\d{1,2})?)/);
  const amountPaise = numMatch ? String(Math.round(Number(numMatch[1]) * 100)) : null;

  let intentType = VOICE_INTENTS.UNKNOWN;
  if (/(aaye|income|sale|becha|kamai|mila|received|earned)/i.test(lower)) {
    intentType = VOICE_INTENTS.LOG_INCOME;
  } else if (/(kharch|spent|expense|paid|diya|chai|milk|sabzi)/i.test(lower)) {
    intentType = VOICE_INTENTS.LOG_EXPENSE;
  } else if (/(safe|kharch kar sakta)/i.test(lower)) {
    intentType = VOICE_INTENTS.CHECK_SAFE_TO_SPEND;
  } else if (/(balance|kitna paisa)/i.test(lower)) {
    intentType = VOICE_INTENTS.CHECK_BALANCE;
  }

  return {
    intentType,
    amountPaise,
    requiresClarification: intentType === VOICE_INTENTS.UNKNOWN || !amountPaise,
  };
}

export function createVoiceRouter({ sequelize, env, authenticate }) {
  const router = express.Router();

  router.post('/voice/transcribe', authenticate, async (req, res, next) => {
    try {
      const parsed = transcribeVoiceSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(422).json(errorResponse('VALIDATION_ERROR', 'Invalid audio payload', parsed.error.flatten(), req.requestId));
      }

      let aiRes;
      try {
        aiRes = await fetch(`${env.INTERNAL_AI_URL}/internal/v1/speech/transcribe`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Internal-AI-Key': env.INTERNAL_AI_KEY,
          },
          body: JSON.stringify({
            audio_base64: parsed.data.audioBase64,
            mime_type: parsed.data.mimeType,
            language: parsed.data.language,
          }),
          signal: AbortSignal.timeout(10000),
        });
      } catch {
        return res.status(503).json(
          errorResponse('SPEECH_PROVIDER_UNAVAILABLE', 'Speech transcription service is unavailable; use manual text input', null, req.requestId)
        );
      }

      if (aiRes.status === 503) {
        return res.status(503).json(
          errorResponse('SPEECH_PROVIDER_UNAVAILABLE', 'Speech transcription provider is not configured; use manual text input', null, req.requestId)
        );
      }
      if (!aiRes.ok) {
        return res.status(502).json(
          errorResponse('AI_GATEWAY_ERROR', 'Speech transcription failed', null, req.requestId)
        );
      }

      const aiJson = await aiRes.json();
      return res.json(
        okResponse(
          {
            transcript: aiJson.transcript,
            language: aiJson.language,
            confidence: aiJson.confidence ?? null,
          },
          { requestId: req.requestId }
        )
      );
    } catch (err) {
      return next(err);
    }
  });

  router.post('/voice/sessions', authenticate, async (req, res, next) => {
    try {
      const parsed = createVoiceSessionSchema.safeParse(req.body ?? {});
      if (!parsed.success) {
        return res.status(422).json(errorResponse('VALIDATION_ERROR', 'Invalid voice session payload', parsed.error.flatten(), req.requestId));
      }
      const [[session]] = await sequelize.query(
        `INSERT INTO voice_sessions (user_id, language, adaptive_mode)
         VALUES (:userId, :language, :adaptiveMode)
         RETURNING id, language, adaptive_mode, status, created_at`,
        {
          replacements: {
            userId: req.auth.userId,
            language: parsed.data.language,
            adaptiveMode: parsed.data.adaptiveMode,
          },
        }
      );
      return res.status(201).json(okResponse(session, { requestId: req.requestId }));
    } catch (err) {
      return next(err);
    }
  });

  // Reconciled endpoint for VOC-09 Voice History
  router.get('/voice/sessions', authenticate, async (req, res, next) => {
    try {
      const limit = Math.min(Math.max(Number(req.query.limit) || 20, 1), 100);
      const [rows] = await sequelize.query(
        `SELECT id, language, adaptive_mode, status, created_at
         FROM voice_sessions WHERE user_id = :userId ORDER BY created_at DESC LIMIT :limit`,
        { replacements: { userId: req.auth.userId, limit } }
      );
      return res.json(okResponse(rows, { requestId: req.requestId, hasMore: rows.length === limit }));
    } catch (err) {
      return next(err);
    }
  });

  router.post('/voice/sessions/:sessionId/intents', authenticate, async (req, res, next) => {
    try {
      const parsed = extractVoiceIntentSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(422).json(errorResponse('VALIDATION_ERROR', 'Invalid transcript payload', parsed.error.flatten(), req.requestId));
      }

      const [sessions] = await sequelize.query(
        `SELECT id, language, adaptive_mode FROM voice_sessions WHERE id = :sessionId AND user_id = :userId`,
        { replacements: { sessionId: req.params.sessionId, userId: req.auth.userId } }
      );
      if (sessions.length === 0) {
        return res.status(404).json(errorResponse('NOT_FOUND', 'Voice session not found', null, req.requestId));
      }

      let extracted = null;
      try {
        const aiRes = await fetch(`${env.INTERNAL_AI_URL}/internal/v1/intents/extract`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Internal-AI-Key': env.INTERNAL_AI_KEY,
          },
          body: JSON.stringify({
            transcript: parsed.data.transcript,
            language: sessions[0].language,
            adaptive_mode: sessions[0].adaptive_mode,
          }),
          signal: AbortSignal.timeout(2500),
        });
        if (aiRes.ok) {
          const aiJson = await aiRes.json();
          if (aiJson.intent_type && aiJson.intent_type !== 'UNKNOWN') {
            extracted = {
              intentType: aiJson.intent_type,
              amountPaise: aiJson.amount_paise ?? null,
            };
          }
        }
      } catch {
        // Fallback when FastAPI is unavailable
      }

      if (!extracted) {
        extracted = parseTranscriptFallback(parsed.data.transcript);
      }

      const status = extracted.intentType === VOICE_INTENTS.UNKNOWN ? 'INVALID' : 'PENDING_CONFIRMATION';

      const [[intent]] = await sequelize.query(
        `INSERT INTO voice_intents (
           voice_session_id, user_id, intent_type, transcript, amount_paise,
           extracted_entities, status, expires_at
         ) VALUES (
           :sessionId, :userId, :intentType, :transcript, :amountPaise,
           :entities::jsonb, :status, NOW() + INTERVAL '15 minutes'
         )
         RETURNING id, intent_type, transcript, amount_paise, extracted_entities, status, expires_at`,
        {
          replacements: {
            sessionId: req.params.sessionId,
            userId: req.auth.userId,
            intentType: extracted.intentType,
            transcript: parsed.data.transcript,
            amountPaise: extracted.amountPaise,
            entities: JSON.stringify({}),
            status,
          },
        }
      );

      return res.status(201).json(
        okResponse(
          {
            id: intent.id,
            intentType: intent.intent_type,
            transcript: intent.transcript,
            amountPaise: intent.amount_paise ? String(intent.amount_paise) : null,
            status: intent.status,
            expiresAt: intent.expires_at,
          },
          { requestId: req.requestId }
        )
      );
    } catch (err) {
      return next(err);
    }
  });

  // Reconciled editable preview endpoint (VOC-05)
  router.patch('/voice/intents/:intentId', authenticate, async (req, res, next) => {
    try {
      const parsed = patchVoiceIntentSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(422).json(errorResponse('VALIDATION_ERROR', 'Invalid voice intent patch', parsed.error.flatten(), req.requestId));
      }
      const { intentType, amountPaise, merchantName, note } = parsed.data;
      const [rows] = await sequelize.query(
        `UPDATE voice_intents
         SET intent_type = COALESCE(:intentType, intent_type),
             amount_paise = COALESCE(:amountPaise, amount_paise),
             extracted_entities = extracted_entities || :patchEntities::jsonb,
             status = 'PENDING_CONFIRMATION',
             updated_at = NOW()
         WHERE id = :intentId AND user_id = :userId AND status IN ('EXTRACTED', 'INVALID', 'PENDING_CONFIRMATION')
         RETURNING id, intent_type, amount_paise, extracted_entities, status`,
        {
          replacements: {
            intentId: req.params.intentId,
            userId: req.auth.userId,
            intentType: intentType ?? null,
            amountPaise: amountPaise ?? null,
            patchEntities: JSON.stringify({
              ...(merchantName !== undefined ? { merchantName } : {}),
              ...(note !== undefined ? { note } : {}),
            }),
          },
        }
      );
      if (rows.length === 0) {
        return res.status(404).json(errorResponse('NOT_FOUND', 'Editable voice intent not found', null, req.requestId));
      }
      const i = rows[0];
      return res.json(
        okResponse(
          {
            id: i.id,
            intentType: i.intent_type,
            amountPaise: i.amount_paise ? String(i.amount_paise) : null,
            extractedEntities: i.extracted_entities,
            status: i.status,
          },
          { requestId: req.requestId }
        )
      );
    } catch (err) {
      return next(err);
    }
  });

  // Explicit user confirmation required before executing any ledger write
  router.post('/voice/intents/:intentId/confirm', authenticate, async (req, res, next) => {
    try {
      const [rows] = await sequelize.query(
        `SELECT id, intent_type, amount_paise, extracted_entities, status, expires_at
         FROM voice_intents WHERE id = :intentId AND user_id = :userId`,
        { replacements: { intentId: req.params.intentId, userId: req.auth.userId } }
      );
      if (rows.length === 0) {
        return res.status(404).json(errorResponse('NOT_FOUND', 'Voice intent not found', null, req.requestId));
      }
      const intent = rows[0];
      if (intent.status !== 'PENDING_CONFIRMATION') {
        return res.status(409).json(errorResponse('INVALID_INTENT_STATE', `Intent cannot be confirmed from state ${intent.status}`, null, req.requestId));
      }
      if (intent.expires_at && new Date(intent.expires_at) <= new Date()) {
        await sequelize.query(`UPDATE voice_intents SET status = 'EXPIRED', updated_at = NOW() WHERE id = :id`, {
          replacements: { id: intent.id },
        });
        return res.status(409).json(errorResponse('VOICE_INTENT_EXPIRED', 'Voice intent has expired', null, req.requestId));
      }

      let ledgerResult = null;
      if (intent.intent_type === VOICE_INTENTS.LOG_INCOME || intent.intent_type === VOICE_INTENTS.LOG_EXPENSE) {
        if (!intent.amount_paise || BigInt(intent.amount_paise) <= 0n) {
          return res.status(422).json(errorResponse('VALIDATION_ERROR', 'Positive amountPaise is required before confirmation', null, req.requestId));
        }
        ledgerResult = await createLedgerTransaction({
          sequelize,
          userId: req.auth.userId,
          idempotencyKey: `voice-confirm:${intent.id}`,
          payload: {
            type: intent.intent_type === VOICE_INTENTS.LOG_INCOME ? 'INCOME' : 'EXPENSE',
            amountPaise: String(intent.amount_paise),
            currency: 'INR',
            merchantName: intent.extracted_entities?.merchantName,
            note: intent.extracted_entities?.note || 'Voice confirmed entry',
          },
        });
      }

      await sequelize.query(`UPDATE voice_intents SET status = 'EXECUTED', updated_at = NOW() WHERE id = :id`, {
        replacements: { id: intent.id },
      });

      return res.json(
        okResponse(
          {
            intentId: intent.id,
            status: 'EXECUTED',
            transaction: ledgerResult?.body ?? null,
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
