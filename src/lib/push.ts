import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { ensureNotificationPermission } from './reminders';
import { supabase } from './supabase';

export { isAlertPressure, notificationTarget } from './pushRoutes';

/** Must match PATIENT_CHANNEL and STAFF_CHANNEL in supabase/functions/send-push. */
const CHANNELS = {
  patient: {
    id: 'clinic-messages',
    name: 'Mensagens do consultório',
    description: 'Recados, respostas aos pedidos e documentos novos',
    importance: Notifications.AndroidImportance.HIGH,
  },
  staff: {
    id: 'clinic-alerts',
    name: 'Alertas dos pacientes',
    description: 'Pressão muito alta, sintomas graves no diário e pedidos novos',
    importance: Notifications.AndroidImportance.MAX,
  },
} as const;

export type PushAudience = keyof typeof CHANNELS;

let registered: string | null = null;

/**
 * Registers this phone for push notifications.
 * - patient: the clinic's messages (notices, answers to requests, new documents, care plan changes).
 * - staff (doctor or secretary): alerts about patients and new requests. Call it only after
 *   two-step verification, so nothing about patients reaches a session that has not finished it.
 * Needs a development or store build linked to EAS: Expo Go on Android has no remote push since
 * SDK 53, and without an EAS projectId there is no token. In those cases it does nothing.
 */
export async function registerForClinicPush(audience: PushAudience = 'patient'): Promise<void> {
  if (Platform.OS === 'web' || !Device.isDevice || registered) return;
  const projectId = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
  if (!projectId) return;
  try {
    // Android 13+: the channel must exist before asking for the token.
    if (Platform.OS === 'android') {
      const ch = CHANNELS[audience];
      await Notifications.setNotificationChannelAsync(ch.id, {
        name: ch.name,
        description: ch.description,
        importance: ch.importance,
        // No `sound` key: the channel uses the phone's default sound. Passing 'default'
        // is read as a custom sound file name, which the app does not ship.
        enableVibrate: true,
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

