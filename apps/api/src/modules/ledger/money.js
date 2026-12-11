/**
 * Deterministic integer-paise monetary helpers. Floating-point arithmetic is prohibited.
 */

export function parsePaise(value) {
  if (typeof value === 'bigint') return value;
  if (typeof value === 'string' && /^\d+$/.test(value)) return BigInt(value);
  if (typeof value === 'number' && Number.isSafeInteger(value) && value >= 0) return BigInt(value);
  throw new TypeError(`Invalid non-negative integer paise value: ${String(value)}`);
}

/**
 * Allocate an integer paise amount across basis-point weights (sum = 10000),
 * assigning any remainder paise to the first bucket so total is always exact.
 */
export function allocateByBasisPoints(totalPaise, weightsBps) {
  const total = parsePaise(totalPaise);
  const sumBps = weightsBps.reduce((acc, w) => acc + w, 0);
  if (sumBps !== 10000) {
    throw new RangeError(`Basis points must sum to 10000, got ${sumBps}`);
  }

  const allocations = weightsBps.map((bps) => (total * BigInt(bps)) / 10000n);
  const allocatedSum = allocations.reduce((acc, a) => acc + a, 0n);
  allocations[0] += total - allocatedSum;
  return allocations.map((a) => a.toString());
}
