import { describe, it, expect } from 'vitest';
import { allocateByBasisPoints } from '../src/modules/ledger/money.js';
import { computeSafeToSpend } from '../src/modules/intelligence/afre.js';

describe('Ledger & AFRE Integer Paise Math', () => {
  it('allocates exact paise across 60/25/15 vaults with remainder safety', () => {
    const [stock, bills, emergency] = allocateByBasisPoints('100000', [6000, 2500, 1500]);
    expect(stock).toBe('60000');
    expect(bills).toBe('25000');
    expect(emergency).toBe('15000');

    const odd = allocateByBasisPoints('100', [6000, 2500, 1500]);
    expect(odd.reduce((s, v) => s + BigInt(v), 0n)).toBe(100n);
  });

  it('computes Safe-to-Spend and shortfallPaise deterministically', () => {
    expect(
      computeSafeToSpend({
        liquidBalancePaise: '1425000',
        upcomingObligationsPaise: '320000',
        protectedReservesPaise: '921000',
      })
    ).toEqual({ safeToSpendPaise: '184000', shortfallPaise: '0' });

    expect(
      computeSafeToSpend({
        liquidBalancePaise: '100000',
        upcomingObligationsPaise: '80000',
        protectedReservesPaise: '50000',
      })
    ).toEqual({ safeToSpendPaise: '0', shortfallPaise: '30000' });
  });
});
