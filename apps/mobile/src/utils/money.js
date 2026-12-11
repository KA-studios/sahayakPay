/**
 * Integer-paise Indian currency formatting and parsing (no floating-point arithmetic).
 */

function formatIndianInteger(intStr) {
  if (intStr.length <= 3) return intStr;
  const lastThree = intStr.slice(-3);
  const rest = intStr.slice(0, -3);
  const groupedRest = rest.replace(/\B(?=(\d{2})+(?!\d))/g, ',');
  return `${groupedRest},${lastThree}`;
}

/**
 * Formats integer paise (string or bigint) into Indian rupee display (e.g., "₹1,25,000.00").
 */
export function formatPaiseInr(paiseInput, { showPlus = false } = {}) {
  let value;
  try {
    value = typeof paiseInput === 'bigint' ? paiseInput : BigInt(String(paiseInput ?? '0'));
  } catch {
    value = 0n;
  }

  const isNegative = value < 0n;
  const abs = isNegative ? -value : value;
  const rupees = abs / 100n;
  const paise = (abs % 100n).toString().padStart(2, '0');
  const formattedRupees = formatIndianInteger(rupees.toString());
  const sign = isNegative ? '-' : showPlus && abs > 0n ? '+' : '';

  return `${sign}₹${formattedRupees}.${paise}`;
}

/**
 * Converts a decimal rupee string (e.g. "1500.50" or "500") to integer paise string
 * using pure string arithmetic (never floating-point). Returns null if invalid.
 */
export function parseRupeesToPaiseString(rupeeInput) {
  const cleaned = String(rupeeInput ?? '').replace(/[₹,\s]/g, '').trim();
  if (!cleaned) return null;
  const match = cleaned.match(/^(\d+)(?:\.(\d{1,2}))?$/);
  if (!match) return null;

  const whole = BigInt(match[1]);
  const frac = BigInt((match[2] ?? '').padEnd(2, '0'));
  const total = whole * 100n + frac;
  return total.toString();
}

/**
 * Converts integer paise string (e.g. "150050") to editable rupee input string ("1500.50" or "500").
 */
export function paiseToRupeeInput(paiseInput) {
  try {
    const val = BigInt(String(paiseInput ?? '0'));
    if (val <= 0n) return '';
    const whole = val / 100n;
    const frac = val % 100n;
    return frac === 0n ? whole.toString() : `${whole.toString()}.${frac.toString().padStart(2, '0')}`;
  } catch {
    return '';
  }
}

export function generateIdempotencyKey(prefix = 'sp') {
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return `${prefix}-${globalThis.crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}
