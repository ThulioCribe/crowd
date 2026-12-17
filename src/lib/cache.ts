import AsyncStorage from '@react-native-async-storage/async-storage';

// Last data each screen loaded, kept on the phone so the app still shows
// something useful without internet. Keyed per user.
type Entry<T> = { at: number; data: T };

const k = (userId: string, key: string) => `ritmo.cache.${userId}.${key}`;

export async function readCache<T>(userId: string, key: string): Promise<Entry<T> | null> {
  try {
    const raw = await AsyncStorage.getItem(k(userId, key));
    return raw ? (JSON.parse(raw) as Entry<T>) : null;
  } catch {
    return null;
  }
}

export async function writeCache<T>(userId: string, key: string, data: T) {
  try {
    await AsyncStorage.setItem(k(userId, key), JSON.stringify({ at: Date.now(), data }));
  } catch {
    // Storage full or unavailable: caching is best effort.
  }
}

/** Removes the saved copies of this user's data from the phone (on sign-out). Pass `withQueue` to also drop unsent writes. */
export async function clearUserCache(userId: string, withQueue = false) {
  try {
    const keys = await AsyncStorage.getAllKeys();
    await AsyncStorage.multiRemove(keys.filter((x) => x.startsWith(`ritmo.cache.${userId}.`) || (withQueue && x === `ritmo.queue.${userId}`)));
  } catch {}
}
