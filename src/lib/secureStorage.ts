import AsyncStorage from '@react-native-async-storage/async-storage';
import * as aesjs from 'aes-js';
import * as Crypto from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

// Health data and the session are stored encrypted on the phone.
// Values can be larger than SecureStore allows (about 2 KB), so each value is
// encrypted with AES-256-CTR under a fresh random key, the key is kept in the
// phone's secure keychain (SecureStore) and only the ciphertext goes to
// AsyncStorage. Same pattern as Supabase's React Native guide.
const PREFIX = 'enc1:';
const keyName = (k: string) => `ritmo_k_${k.replace(/[^A-Za-z0-9._-]/g, '_')}`;
const native = Platform.OS === 'ios' || Platform.OS === 'android';

// UTF-8 that also handles emoji (aes-js's own helper breaks on surrogate pairs).
function utf8Encode(str: string): Uint8Array {
  const out: number[] = [];
  for (const ch of str) {
    const c = ch.codePointAt(0)!;
    if (c < 0x80) out.push(c);
    else if (c < 0x800) out.push(0xc0 | (c >> 6), 0x80 | (c & 63));
    else if (c < 0x10000) out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
    else out.push(0xf0 | (c >> 18), 0x80 | ((c >> 12) & 63), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
  }
  return Uint8Array.from(out);
}

function utf8Decode(b: Uint8Array): string {
  let s = '';
  for (let i = 0; i < b.length; ) {
    const x = b[i];
    let c: number;
    if (x < 0x80) c = b[i++];
    else if (x < 0xe0) c = ((x & 31) << 6) | (b[i + 1] & 63), (i += 2);
    else if (x < 0xf0) c = ((x & 15) << 12) | ((b[i + 1] & 63) << 6) | (b[i + 2] & 63), (i += 3);
    else c = ((x & 7) << 18) | ((b[i + 1] & 63) << 12) | ((b[i + 2] & 63) << 6) | (b[i + 3] & 63), (i += 4);
    s += String.fromCodePoint(c);
  }
  return s;
}

async function encrypt(key: string, value: string) {
  const raw = Crypto.getRandomBytes(32);
  const cipher = new aesjs.ModeOfOperation.ctr(raw, new aesjs.Counter(1));
  const bytes = cipher.encrypt(utf8Encode(value));
  await SecureStore.setItemAsync(keyName(key), aesjs.utils.hex.fromBytes(raw));
  return PREFIX + aesjs.utils.hex.fromBytes(bytes);
}

async function decrypt(key: string, stored: string) {
  const hexKey = await SecureStore.getItemAsync(keyName(key));
  if (!hexKey) return null;
  const cipher = new aesjs.ModeOfOperation.ctr(aesjs.utils.hex.toBytes(hexKey), new aesjs.Counter(1));
  const bytes = cipher.decrypt(aesjs.utils.hex.toBytes(stored.slice(PREFIX.length)));
  return utf8Decode(bytes);
}

export const secureStorage = {
  async getItem(key: string): Promise<string | null> {
    const stored = await AsyncStorage.getItem(key);
    if (stored == null || !native) return stored;
    if (!stored.startsWith(PREFIX)) {
      // Saved by an older version, unencrypted: encrypt it now.
      await secureStorage.setItem(key, stored);
      return stored;
    }
    try {
      return await decrypt(key, stored);
    } catch {
      return null;
    }
  },
  async setItem(key: string, value: string): Promise<void> {
    if (!native) return AsyncStorage.setItem(key, value);
    await AsyncStorage.setItem(key, await encrypt(key, value));
  },
  async removeItem(key: string): Promise<void> {
    await AsyncStorage.removeItem(key);
    if (native) await SecureStore.deleteItemAsync(keyName(key)).catch(() => {});
  },
};
