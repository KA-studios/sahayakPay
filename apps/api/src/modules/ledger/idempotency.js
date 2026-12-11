import crypto from 'node:crypto';

export function canonicalStringify(value) {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map(canonicalStringify).join(',')}]`;
  }
  const keys = Object.keys(value).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalStringify(value[k])}`).join(',')}}`;
}

export function hashCanonicalRequest(payload) {
  return crypto.createHash('sha256').update(canonicalStringify(payload)).digest('hex');
}

export async function claimIdempotencyKey({ sequelize, transaction, userId, operation, idempotencyKey, requestHash }) {
  const [inserted] = await sequelize.query(
    `INSERT INTO idempotency_keys (user_id, operation, idempotency_key, request_hash)
     VALUES (:userId, :operation, :idempotencyKey, :requestHash)
     ON CONFLICT (user_id, operation, idempotency_key) DO NOTHING
     RETURNING id`,
    {
      replacements: { userId, operation, idempotencyKey, requestHash },
      transaction,
    }
  );

  if (inserted.length > 0) {
    return { status: 'CLAIMED', recordId: inserted[0].id };
  }

  const [[existing]] = await sequelize.query(
    `SELECT id, request_hash, response_status, response_body
     FROM idempotency_keys
     WHERE user_id = :userId AND operation = :operation AND idempotency_key = :idempotencyKey
     FOR UPDATE`,
    {
      replacements: { userId, operation, idempotencyKey },
      transaction,
    }
  );

  if (existing.request_hash !== requestHash) {
    const err = new Error('Idempotency-Key reused with a different request payload');
    err.statusCode = 409;
    err.code = 'IDEMPOTENCY_KEY_REUSED';
    throw err;
  }

  return {
    status: 'REPLAY',
    responseStatus: existing.response_status,
    responseBody: existing.response_body,
  };
}

export async function saveIdempotencyResponse({ sequelize, transaction, recordId, responseStatus, responseBody }) {
  await sequelize.query(
    `UPDATE idempotency_keys
     SET response_status = :responseStatus, response_body = :responseBody::jsonb
     WHERE id = :recordId`,
    {
      replacements: {
        recordId,
        responseStatus,
        responseBody: JSON.stringify(responseBody),
      },
      transaction,
    }
  );
}
