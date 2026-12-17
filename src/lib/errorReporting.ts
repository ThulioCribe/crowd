import Constants from 'expo-constants';
import { Platform } from 'react-native';
import { supabase } from './supabase';

// Sends app crashes and unexpected errors to the app_errors table, so the team
// sees them in the Supabase dashboard. Only for signed-in users, a few per run,
// and never with the contents of the screen: just the message and the stack.
const MAX_PER_RUN = 10;
let sent = 0;
const seen = new Set<string>();

export async function reportError(error: unknown, opts: { screen?: string; fatal?: boolean } = {}) {
  try {
    const err = error instanceof Error ? error : new Error(String(error));
    const key = `${err.name}:${err.message}`.slice(0, 200);
    if (seen.has(key) || sent >= MAX_PER_RUN) return;
    seen.add(key);
    const { data } = await supabase.auth.getSession();
    if (!data.session) return;
    sent++;
    await supabase.from('app_errors').insert({
      message: `${err.name}: ${err.message}`.slice(0, 500),
      stack: (err.stack ?? '').slice(0, 4000) || null,
      screen: opts.screen?.slice(0, 120) ?? null,
      platform: `${Platform.OS} ${Platform.Version}`.slice(0, 40),
      app_version: (Constants.expoConfig?.version ?? '').slice(0, 40) || null,
      is_fatal: !!opts.fatal,
    });
  } catch {
    // Reporting must never crash the app.
  }
}

let installed = false;

/** Catches errors no screen handled. Call once at startup. */
export function installGlobalErrorHandler() {
  if (installed) return;
  installed = true;
  const g = globalThis as { ErrorUtils?: { getGlobalHandler: () => (e: unknown, fatal?: boolean) => void; setGlobalHandler: (h: (e: unknown, fatal?: boolean) => void) => void } };
  const eu = g.ErrorUtils;
  if (!eu) return;
  const previous = eu.getGlobalHandler();
  eu.setGlobalHandler((e, fatal) => {
    reportError(e, { fatal });
    previous(e, fatal);
  });
}
