import { useNetworkState } from 'expo-network';

/** True when the device reports it is offline (unknown counts as online). */
export function useOnline() {
  const state = useNetworkState();
  return state.isConnected !== false && state.isInternetReachable !== false;
}

/** Supabase/fetch errors caused by having no connection, as opposed to server-side errors. */
export function isNetworkError(err: unknown) {
  if (!err) return false;
  const msg = String((err as { message?: string }).message ?? err).toLowerCase();
  return /network|fetch|timeout|timed out|offline|internet|abort/.test(msg);
}
