import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import { syncAppointmentReminders, syncReminders } from './reminders';
import { supabase } from './supabase';

const MIN_INTERVAL_MS = 30 * 60 * 1000;

/**
 * Rebuilds medication and appointment reminders whenever the app opens or
 * comes back to the foreground (at most every 30 minutes), so a new phone,
 * a reinstall or changes made elsewhere never leave the patient without alerts.
 */
export function useReminderSync(userId: string | null, isPatient: boolean) {
  const last = useRef(0);

  useEffect(() => {
    if (!userId || !isPatient) return;
    let running = false;

    async function run(force = false) {
      if (running || (!force && Date.now() - last.current < MIN_INTERVAL_MS)) return;
      running = true;
      try {
        const [m, a] = await Promise.all([
          supabase.from('medications').select('*'),
          supabase.from('appointments').select('*').eq('done', false).gte('scheduled_at', new Date().toISOString()),
        ]);
        if (!m.error && m.data) await syncReminders(m.data);
        if (!a.error && a.data) await syncAppointmentReminders(a.data);
        if (!m.error && !a.error) last.current = Date.now();
      } finally {
        running = false;
      }
    }

    run(true);
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') run();
    });
    return () => sub.remove();
  }, [userId, isPatient]);
}
