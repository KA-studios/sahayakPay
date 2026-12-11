import {
  clearOfflineDrafts,
  loadOfflineDrafts,
  removeOfflineDraft,
  saveOfflineDraft,
  syncOfflineDrafts,
} from '../src/storage/offlineDrafts';
import {
  clearQuickUnlockPin,
  hasQuickUnlockPin,
  setQuickUnlockPin,
  verifyQuickUnlockPin,
} from '../src/auth/quickUnlock';

describe('Offline Drafts Storage & Safe Sync', () => {
  beforeEach(async () => {
    await clearOfflineDrafts();
  });

  it('saves drafts as PENDING_OFFLINE_DRAFT with integer paise and Idempotency-Key', async () => {
    const draft = await saveOfflineDraft({
      type: 'EXPENSE',
      amountPaise: '25000',
      merchantName: 'Chai Tapri',
      note: 'Tea & snacks',
    });

    expect(draft.status).toBe('PENDING_OFFLINE_DRAFT');
    expect(draft.amountPaise).toBe('25000');
    expect(draft.idempotencyKey).toBeTruthy();

    const list = await loadOfflineDrafts();
    expect(list).toHaveLength(1);
    expect(list[0].id).toBe(draft.id);

    await removeOfflineDraft(draft.id);
    expect(await loadOfflineDrafts()).toHaveLength(0);
  });

  it('rejects non-positive or non-integer amounts', async () => {
    await expect(saveOfflineDraft({ type: 'EXPENSE', amountPaise: '0' })).rejects.toThrow();
    await expect(saveOfflineDraft({ type: 'EXPENSE', amountPaise: '12.50' })).rejects.toThrow();
  });

  it('retains failed drafts and removes only confirmed drafts during sync', async () => {
    const d1 = await saveOfflineDraft({ type: 'INCOME', amountPaise: '100000', note: 'Sale 1' });
    const d2 = await saveOfflineDraft({ type: 'EXPENSE', amountPaise: '30000', note: 'Fuel' });

    const result = await syncOfflineDrafts(async (draft) => {
      if (draft.id === d2.id) {
        throw new Error('Network timeout');
      }
    });

    expect(result.syncedIds).toEqual([d1.id]);
    expect(result.failed).toEqual([{ id: d2.id, error: 'Network timeout' }]);

    const remaining = await loadOfflineDrafts();
    expect(remaining).toHaveLength(1);
    expect(remaining[0].id).toBe(d2.id);
  });
});

describe('Local Quick-Unlock PIN', () => {
  beforeEach(async () => {
    await clearQuickUnlockPin();
  });

  it('hashes and verifies a 4-6 digit PIN without storing plaintext', async () => {
    expect(await hasQuickUnlockPin()).toBe(false);
    await setQuickUnlockPin('2580');
    expect(await hasQuickUnlockPin()).toBe(true);
    expect(await verifyQuickUnlockPin('2580')).toBe(true);
    expect(await verifyQuickUnlockPin('0000')).toBe(false);
  });

  it('rejects invalid PIN formats', async () => {
    await expect(setQuickUnlockPin('12')).rejects.toThrow();
    await expect(setQuickUnlockPin('abcd')).rejects.toThrow();
  });
});
