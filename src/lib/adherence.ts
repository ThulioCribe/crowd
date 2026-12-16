import type { Medication, MedicationLog } from './supabase';

const DAY = 86400000;

export const localDate = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

const toMinutes = (t: string) => {
  const [h, m] = t.split(':').map(Number);
  return h * 60 + m;
};

/** Share of scheduled doses taken over the last `days` days (today only counts doses already due). */
export function adherence(meds: Medication[], logs: MedicationLog[], days = 7): number | null {
  const now = new Date();
  const nowMin = now.getHours() * 60 + now.getMinutes();
  let scheduled = 0;
  let taken = 0;
  for (let i = 0; i < days; i++) {
    const key = localDate(new Date(now.getTime() - i * DAY));
    for (const m of meds.filter((x) => x.active)) {
      if (localDate(new Date(m.created_at)) > key) continue;
      for (const t of m.times) {
        if (i === 0 && toMinutes(t) > nowMin) continue;
        scheduled++;
        if (logs.some((l) => l.medication_id === m.id && l.scheduled_time === t && l.taken_on === key)) taken++;
      }
    }
  }
  return scheduled ? Math.round((taken / scheduled) * 100) : null;
}
