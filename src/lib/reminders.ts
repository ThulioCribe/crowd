import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import type { Medication } from './supabase';

const CHANNEL_ID = 'medication-reminders';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

export async function ensureNotificationPermission(): Promise<boolean> {
  if (Platform.OS === 'web' || !Device.isDevice) return false;
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
      name: 'Lembretes de remédio',
      importance: Notifications.AndroidImportance.HIGH,
    });
  }
  const current = await Notifications.getPermissionsAsync();
  if (current.granted) return true;
  const asked = await Notifications.requestPermissionsAsync();
  return asked.granted;
}

export function parseTime(value: string): { hour: number; minute: number } | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec(value.trim());
  if (!match) return null;
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  if (hour > 23 || minute > 59) return null;
  return { hour, minute };
}

/**
 * Reminders live only on the device, so the whole schedule is rebuilt from
 * the medication list whenever it changes.
 */
export async function syncReminders(medications: Medication[]): Promise<number> {
  if (Platform.OS === 'web') return 0;
  await Notifications.cancelAllScheduledNotificationsAsync();
  const allowed = await ensureNotificationPermission();
  if (!allowed) return 0;

  let count = 0;
  for (const med of medications.filter((m) => m.active)) {
    for (const time of med.times) {
      const parsed = parseTime(time);
      if (!parsed) continue;
      await Notifications.scheduleNotificationAsync({
        content: {
          title: `Hora do remédio: ${med.name}`,
          body: med.dose ? `Tomar ${med.dose}` : 'Não esqueça de tomar sua dose.',
          data: { medicationId: med.id },
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DAILY,
          channelId: CHANNEL_ID,
          ...parsed,
        },
      });
      count++;
    }
  }
  return count;
}
