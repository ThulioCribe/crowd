import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import type { Appointment, Medication } from './supabase';

const CHANNEL_ID = 'medication-reminders';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

// Android channel for reminders. If the device refuses to create it (seen in
// Expo Go on some Android versions), reminders fall back to the default channel.
let channelId: string | undefined;

async function ensureChannel() {
  if (Platform.OS !== 'android' || channelId) return;
  try {
    await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
      name: 'Lembretes de remédio',
      description: 'Avisos na hora de tomar cada remédio',
      importance: Notifications.AndroidImportance.HIGH,
      // No `sound` key: default sound ('default' would be read as a missing custom file).
      enableVibrate: true,
      vibrationPattern: [0, 250, 250, 250],
      lightColor: '#C62839',
      lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
      showBadge: false,
    });
    channelId = CHANNEL_ID;
  } catch (e) {
    console.warn('[reminders] could not create notification channel, using default', e);
  }
}

export async function ensureNotificationPermission(): Promise<boolean> {
  if (Platform.OS === 'web' || !Device.isDevice) return false;
  try {
    const current = await Notifications.getPermissionsAsync();
    const granted = current.granted || (await Notifications.requestPermissionsAsync()).granted;
    if (granted) await ensureChannel();
    return granted;
  } catch (e) {
    console.warn('[reminders] permission check failed', e);
    return false;
  }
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
  try {
    return await scheduleAll(medications);
  } catch (e) {
    console.warn('[reminders] could not schedule reminders', e);
    return 0;
  }
}

// Cancel only our own scheduled reminders of one kind, so medication and
// appointment reminders can be rebuilt independently.
async function cancelKind(kind: 'med' | 'appt') {
  const all = await Notifications.getAllScheduledNotificationsAsync();
  for (const n of all) {
    const k = (n.content.data as { kind?: string } | null)?.kind;
    if (k === kind || (kind === 'med' && !k)) await Notifications.cancelScheduledNotificationAsync(n.identifier);
  }
}

async function scheduleAll(medications: Medication[]): Promise<number> {
  if (Platform.OS === 'web') return 0;
  await cancelKind('med');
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
          body:
            [med.dose ? `Tomar ${med.dose}` : 'Não esqueça de tomar sua dose.', med.instructions]
              .filter(Boolean)
              .join(' · '),
          data: { kind: 'med', medicationId: med.id },
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DAILY,
          ...(channelId ? { channelId } : {}),
          ...parsed,
        },
      });
      count++;
    }
  }
  return count;
}

const APPT_LEADS = [
  { ms: 24 * 60 * 60 * 1000, label: 'amanhã' },
  { ms: 2 * 60 * 60 * 1000, label: 'daqui a 2 horas' },
];

/** Rebuilds the reminders for upcoming appointments and exams (1 day and 2 hours before). */
export async function syncAppointmentReminders(appointments: Appointment[]): Promise<number> {
  if (Platform.OS === 'web') return 0;
  try {
    await cancelKind('appt');
    const allowed = await ensureNotificationPermission();
    if (!allowed) return 0;
    let count = 0;
    const now = Date.now();
    for (const a of appointments.filter((x) => !x.done)) {
      const at = new Date(a.scheduled_at).getTime();
      const time = new Date(a.scheduled_at).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
      for (const lead of APPT_LEADS) {
        const when = at - lead.ms;
        if (when <= now + 60_000) continue;
        const askConfirm = a.source === 'clinic' && !a.attendance && lead.ms >= 24 * 3600 * 1000;
        const online = a.meet_url ? 'Consulta online: o link está no app' : null;
        await Notifications.scheduleNotificationAsync({
          content: {
            title: askConfirm
              ? `${a.kind === 'exame' ? 'Exame' : 'Consulta'} amanhã: confirme sua presença`
              : `${a.kind === 'exame' ? 'Exame' : 'Consulta'} ${lead.label}: ${a.title}`,
            body: askConfirm
              ? `${a.title}, às ${time}. Toque para confirmar ou avisar o consultório.`
              : [`Às ${time}`, online ?? a.location, a.notes].filter(Boolean).join(' · '),
            data: { kind: 'appt', appointmentId: a.id, url: '/agenda' },
          },
          trigger: {
            type: Notifications.SchedulableTriggerInputTypes.DATE,
            date: when,
            ...(channelId ? { channelId } : {}),
          },
        });
        count++;
      }
    }
    return count;
  } catch (e) {
    console.warn('[reminders] could not schedule appointment reminders', e);
    return 0;
  }
}
