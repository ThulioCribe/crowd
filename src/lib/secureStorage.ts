import AsyncStorage from '@react-native-async-storage/async-storage';
import * as aesjs from 'aes-js';
import * as Crypto from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import { utf8Decode, utf8Encode } from './utf8';

// Health data and the session are stored encrypted on the phone.
// Values can be larger than SecureStore allows (about 2 KB), so each value is
// encrypted with AES-256-CTR under a fresh random key, the key is kept in the
// phone's secure keychain (SecureStore) and only the ciphertext goes to
// AsyncStorage. Same pattern as Supabase's React Native guide.
const PREFIX = 'enc1:';
const keyName = (k: string) => `ritmo_k_${k.replace(/[^A-Za-z0-9._-]/g, '_')}`;
const native = Platform.OS === 'ios' || Platform.OS === 'android';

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
