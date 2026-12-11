import { parsePaise } from '../ledger/money.js';

/**
 * Deterministic Safe-to-Spend calculation (AFRE core).
 * Returns liquidBalance - upcomingObligations - protectedReserves, clamped at 0n,
 * plus any shortfallPaise when obligations + reserves exceed liquid balance.
 */
export function computeSafeToSpend({
  liquidBalancePaise,
  upcomingObligationsPaise,
  protectedReservesPaise,
}) {
  const liquid = parsePaise(liquidBalancePaise);
  const obligations = parsePaise(upcomingObligationsPaise);
  const reserves = parsePaise(protectedReservesPaise);

  const required = obligations + reserves;
  const rawSafe = liquid - required;
  const safeToSpendPaise = rawSafe > 0n ? rawSafe : 0n;
  const shortfallPaise = rawSafe < 0n ? -rawSafe : 0n;

  return {
    safeToSpendPaise: safeToSpendPaise.toString(),
    shortfallPaise: shortfallPaise.toString(),
  };
}
