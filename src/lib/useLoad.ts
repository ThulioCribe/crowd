import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { useAuth } from './auth';
import { readCache, writeCache } from './cache';
import { isNetworkError } from './net';

export type LoadStatus = 'loading' | 'ready' | 'error';

/**
 * Loads screen data every time the screen gets focus.
 * Shows the last saved copy right away (if any), refreshes it from the
 * server, and falls back to the saved copy when there is no internet.
 * `fetcher` must throw on failure.
 */
export function useLoad<T>(key: string, fetcher: () => Promise<T>) {
  const { session } = useAuth();
  const userId = session?.user.id ?? null;
  const [data, setData] = useState<T | null>(null);
  const [status, setStatus] = useState<LoadStatus>('loading');
  const [cachedAt, setCachedAt] = useState<number | null>(null);
  const [offline, setOffline] = useState(false);
  const fetcherRef = useRef(fetcher);
  fetcherRef.current = fetcher;
  const hasData = useRef(false);

  const reload = useCallback(async () => {
    if (!userId) return;
    if (!hasData.current) {
      const cached = await readCache<T>(userId, key);
      if (cached && !hasData.current) {
        setData(cached.data);
        setStatus('ready');
        hasData.current = true;
      }
    }
    try {
      const fresh = await fetcherRef.current();
      setData(fresh);
      setStatus('ready');
      setCachedAt(null);
      setOffline(false);
      hasData.current = true;
      writeCache(userId, key, fresh);
    } catch (e) {
      const net = isNetworkError(e);
      setOffline(net);
      const cached = await readCache<T>(userId, key);
      if (cached) {
        setData(cached.data);
        setCachedAt(cached.at);
        setStatus('ready');
        hasData.current = true;
      } else if (!hasData.current) {
        setStatus('error');
      }
    }
  }, [userId, key]);

  useFocusEffect(
    useCallback(() => {
      reload();
    }, [reload]),
  );

  return { data, setData, status, cachedAt, offline, reload };
}

/** Turns a Supabase `{ data, error }` result into data or a thrown error. */
export function must<T>(res: { data: T | null; error: { message: string } | null }): T {
  if (res.error) throw res.error;
  return (res.data ?? ([] as unknown)) as T;
}

/** State for pull-to-refresh: shows the spinner while `reload` runs. */
export function usePullRefresh(reload: () => Promise<unknown>) {
  const [refreshing, setRefreshing] = useState(false);
  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await reload();
    } finally {
      setRefreshing(false);
    }
  }, [reload]);
  return { refreshing, onRefresh };
}
