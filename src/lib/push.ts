import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { ensureNotificationPermission } from './reminders';
import { supabase } from './supabase';

/** Must match CHANNEL_ID in supabase/functions/send-push. */
const CHANNEL_ID = 'clinic-messages';

let registered: string | null = null;

/**
 * Registers this phone to receive the clinic's messages (notices, answers to
 * requests, new documents, care plan changes). Needs a development or store
 * build linked to EAS: Expo Go on Android has no remote push since SDK 53, and
 * without an EAS projectId there is no token. In those cases it does nothing.
 */
export async function registerForClinicPush(): Promise<void> {
  if (Platform.OS === 'web' || !Device.isDevice || registered) return;
  const projectId = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
  if (!projectId) return;
  try {
    // Android 13+: the channel must exist before asking for the token.
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
        name: 'Mensagens do consultório',
        description: 'Recados, respostas aos pedidos e documentos novos',
        importance: Notifications.AndroidImportance.HIGH,
        sound: 'default',
        lightColor: '#C62839',
        lockscreenVisibility: Notifications.AndroidNotificationVisibility.PRIVATE,
      });
    }
    if (!(await ensureNotificationPermission())) return;
    const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId });
    const { error } = await supabase.rpc('register_push_token', { p_token: token, p_platform: Platform.OS });
    if (!error) registered = token;
  } catch (e) {
    console.warn('[push] could not register', e);
  }
}

/** Call before signing out, so the next person on this phone does not get the messages. */
export async function unregisterClinicPush(): Promise<void> {
  if (!registered) return;
  const token = registered;
  registered = null;
  await supabase.rpc('unregister_push_token', { p_token: token }).then(
    () => {},
    () => {},
  );
}

/**
 * Asks the server to send the queued messages now. The text was already
 * written by the database when the clinic saved; this only speeds delivery.
 */
export function flushClinicPush(): void {
  supabase.functions.invoke('send-push', { body: {} }).then(
    ({ error }) => error && console.warn('[push] send-push failed', error),
    (e) => console.warn('[push] send-push failed', e),
  );
}
