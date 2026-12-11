import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { generateIdempotencyKey } from '../utils/money';

const NATIVE_DRAFTS_KEY = 'sahayakpay_offline_drafts_v1';
const IDB_NAME = 'sahayakpay_offline';
const IDB_STORE = 'drafts';

/** In-memory fallback for environments without IndexedDB or SecureStore */
let memoryDrafts = [];

function openIndexedDb() {
  return new Promise((resolve, reject) => {
    if (typeof globalThis.indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = globalThis.indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Failed to open IndexedDB'));
  });
}

async function readAllWeb() {
  if (typeof globalThis.indexedDB === 'undefined') {
    return [...memoryDrafts];
  }
  try {
    const db = await openIndexedDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const store = tx.objectStore(IDB_STORE);
      const req = store.getAll();
      req.onsuccess = () => resolve(Array.isArray(req.result) ? req.result : []);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [...memoryDrafts];
  }
}

async function writeAllWeb(drafts) {
  memoryDrafts = [...drafts];
  if (typeof globalThis.indexedDB === 'undefined') {
    return;
  }
  try {
    const db = await openIndexedDb();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      const store = tx.objectStore(IDB_STORE);
      store.clear();
      for (const item of drafts) {
        store.put(item);
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Keep memory mirror if IndexedDB is blocked (e.g. private browsing)
  }
}

/**
 * Loads all pending offline transaction drafts.
 * Offline drafts are always marked PENDING_OFFLINE_DRAFT and never treated as posted ledger entries.
 */
export async function loadOfflineDrafts() {
  if (Platform.OS === 'web') {
    return readAllWeb();
  }
  try {
    const raw = await SecureStore.getItemAsync(NATIVE_DRAFTS_KEY);
    if (!raw) return [...memoryDrafts];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [...memoryDrafts];
  }
}

async function persistDrafts(drafts) {
  memoryDrafts = [...drafts];
  if (Platform.OS === 'web') {
    await writeAllWeb(drafts);
    return;
  }
  try {
    await SecureStore.setItemAsync(NATIVE_DRAFTS_KEY, JSON.stringify(drafts));
  } catch {
    // Fallback remains in memoryDrafts
  }
}

/**
 * Saves a new offline transaction draft with a stable Idempotency-Key so retries cannot duplicate ledger entries.
 *
 * @param {{
 *   type: 'INCOME' | 'EXPENSE',
 *   amountPaise: string,
 *   merchantName?: string,
 *   note?: string,
 *   idempotencyKey?: string,
 * }} draftInput
 */
export async function saveOfflineDraft(draftInput) {
  if (!draftInput?.amountPaise || !/^\d+$/.test(String(draftInput.amountPaise)) || BigInt(draftInput.amountPaise) <= 0n) {
    throw new Error('Offline draft requires positive integer amountPaise');
  }

  const existing = await loadOfflineDrafts();
  const idempotencyKey = draftInput.idempotencyKey || generateIdempotencyKey('offline');
  const draft = {
    id: draftInput.id || idempotencyKey,
    idempotencyKey,
    type: draftInput.type === 'INCOME' ? 'INCOME' : 'EXPENSE',
    amountPaise: String(draftInput.amountPaise),
    currency: 'INR',
    merchantName: draftInput.merchantName || undefined,
    note: draftInput.note || undefined,
    status: 'PENDING_OFFLINE_DRAFT',
    createdAt: new Date().toISOString(),
  };

  const next = [draft, ...existing.filter((d) => d.id !== draft.id)];
  await persistDrafts(next);
  return draft;
}

export async function removeOfflineDraft(draftId) {
  const existing = await loadOfflineDrafts();
  const next = existing.filter((d) => d.id !== draftId);
  await persistDrafts(next);
  return next;
}

export async function clearOfflineDrafts() {
  await persistDrafts([]);
}

/**
 * Synchronizes pending offline drafts sequentially using each draft's Idempotency-Key.
 * Drafts are removed only after the server confirms posting.
 *
 * @param {(draft: object) => Promise<unknown>} postDraftFn
 * @returns {Promise<{ syncedIds: string[], failed: Array<{ id: string, error: string }> }>}
 */
export async function syncOfflineDrafts(postDraftFn) {
  const drafts = await loadOfflineDrafts();
  const syncedIds = [];
  const failed = [];

  for (const draft of drafts) {
    try {
      await postDraftFn(draft);
      syncedIds.push(draft.id);
    } catch (err) {
      failed.push({
        id: draft.id,
        error: err?.message || 'Sync failed',
      });
    }
  }

  if (syncedIds.length > 0) {
    const syncedSet = new Set(syncedIds);
    const remaining = drafts.filter((d) => !syncedSet.has(d.id));
    await persistDrafts(remaining);
  }

  return { syncedIds, failed };
}
