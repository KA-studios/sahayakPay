import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';

const PIN_KEY = 'sahayakpay_quick_pin_v1';
let memoryPinRecord = null;

function isValidPin(pin) {
  return typeof pin === 'string' && /^\d{4,6}$/.test(pin);
}

/**
 * Computes a salted SHA-256 digest when WebCrypto is available,
 * with a deterministic fallback for test/legacy JS runtimes.
 */
async function digestPin(pin, salt) {
  const input = `${salt}:${pin}`;
  if (globalThis.crypto?.subtle && typeof TextEncoder !== 'undefined') {
    const bytes = new TextEncoder().encode(input);
    const hashBuf = await globalThis.crypto.subtle.digest('SHA-256', bytes);
    return Array.from(new Uint8Array(hashBuf))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `fnv1a_${(h >>> 0).toString(16)}`;
}

function generateSalt() {
  return `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

export async function setQuickUnlockPin(pin) {
  if (!isValidPin(pin)) {
    throw new Error('Quick-unlock PIN must be 4 to 6 digits');
  }
  const salt = generateSalt();
  const hash = await digestPin(pin, salt);
  const record = JSON.stringify({ salt, hash });
  memoryPinRecord = record;

  if (Platform.OS !== 'web') {
    await SecureStore.setItemAsync(PIN_KEY, record);
  }
}

export async function hasQuickUnlockPin() {
  if (memoryPinRecord) return true;
  if (Platform.OS === 'web') return false;
  const stored = await SecureStore.getItemAsync(PIN_KEY);
  memoryPinRecord = stored ?? null;
  return Boolean(stored);
}

export async function verifyQuickUnlockPin(pin) {
  if (!isValidPin(pin)) return false;
  let raw = memoryPinRecord;
  if (!raw && Platform.OS !== 'web') {
    raw = await SecureStore.getItemAsync(PIN_KEY);
    memoryPinRecord = raw ?? null;
  }
  if (!raw) return false;
  try {
    const { salt, hash } = JSON.parse(raw);
    const candidate = await digestPin(pin, salt);
    return candidate === hash;
  } catch {
    return false;
  }
}

export async function clearQuickUnlockPin() {
  memoryPinRecord = null;
  if (Platform.OS !== 'web') {
    await SecureStore.deleteItemAsync(PIN_KEY);
  }
}
