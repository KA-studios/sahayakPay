/**
 * Canonical domain enums and API envelope helpers shared across SahayakPay.
 */

export const ADAPTIVE_MODES = Object.freeze({
  STANDARD: 'STANDARD',
  MERCHANT: 'MERCHANT',
  WORKER: 'WORKER',
  SENIOR_SHIELD: 'SENIOR_SHIELD',
});

export const SUPPORTED_LANGUAGES = Object.freeze({
  EN_IN: 'en-IN',
  HI_IN: 'hi-IN',
  OR_IN: 'or-IN',
  BN_IN: 'bn-IN',
});

/**
 * All 11 canonical voice intents reconciled in ARCHITECTURE_DECISIONS.md.
 */
export const VOICE_INTENTS = Object.freeze({
  LOG_EXPENSE: 'LOG_EXPENSE',
  LOG_INCOME: 'LOG_INCOME',
  TRANSFER_FUNDS: 'TRANSFER_FUNDS',
  CHECK_BALANCE: 'CHECK_BALANCE',
  CHECK_SAFE_TO_SPEND: 'CHECK_SAFE_TO_SPEND',
  CREATE_GOAL: 'CREATE_GOAL',
  ADD_TO_GOAL: 'ADD_TO_GOAL',
  CHECK_CREDIT_PASSPORT: 'CHECK_CREDIT_PASSPORT',
  SIMULATE_AFFORDABILITY: 'SIMULATE_AFFORDABILITY',
  CHECK_OBLIGATIONS: 'CHECK_OBLIGATIONS',
  UNKNOWN: 'UNKNOWN',
});

export const TRANSACTION_TYPES = Object.freeze({
  INCOME: 'INCOME',
  EXPENSE: 'EXPENSE',
  TRANSFER: 'TRANSFER',
  REFUND: 'REFUND',
  REVERSAL: 'REVERSAL',
  ADJUSTMENT: 'ADJUSTMENT',
});

export const RISK_DECISIONS = Object.freeze({
  ALLOW: 'ALLOW',
  WARN: 'WARN',
  VERIFY: 'VERIFY',
  REVIEW: 'REVIEW',
});

export function okResponse(data, meta = {}) {
  return { success: true, data, meta };
}

export function errorResponse(code, message, details = null, requestId = null) {
  return {
    success: false,
    error: { code, message, ...(details ? { details } : {}) },
    meta: { ...(requestId ? { requestId } : {}) },
  };
}
