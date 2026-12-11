import { describe, it, expect } from 'vitest';
import { assertBalancedLines } from '../src/modules/ledger/ledger.service.js';
import { hashCanonicalRequest } from '../src/modules/ledger/idempotency.js';

describe('Double-Entry & Idempotency Invariants', () => {
  it('accepts balanced journal lines and rejects unbalanced or dual-sided lines', () => {
    expect(() =>
      assertBalancedLines([
        { ledgerAccountId: 'a1', debitPaise: '150050', creditPaise: '0' },
        { ledgerAccountId: 'a2', debitPaise: '0', creditPaise: '150050' },
      ])
    ).not.toThrow();

    expect(() =>
      assertBalancedLines([
        { ledgerAccountId: 'a1', debitPaise: '100', creditPaise: '0' },
        { ledgerAccountId: 'a2', debitPaise: '0', creditPaise: '99' },
      ])
    ).toThrow(/debits must equal credits/i);

    expect(() =>
      assertBalancedLines([
        { ledgerAccountId: 'a1', debitPaise: '100', creditPaise: '100' },
        { ledgerAccountId: 'a2', debitPaise: '0', creditPaise: '0' },
      ])
    ).toThrow(/either debit or credit/i);
  });

  it('produces identical SHA-256 hashes regardless of JSON key ordering', () => {
    const h1 = hashCanonicalRequest({ type: 'INCOME', amountPaise: '100000', note: 'tea' });
    const h2 = hashCanonicalRequest({ note: 'tea', amountPaise: '100000', type: 'INCOME' });
    expect(h1).toBe(h2);
  });
});
