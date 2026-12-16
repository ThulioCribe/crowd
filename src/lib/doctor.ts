import { adherence } from './adherence';
import { classifyPressure } from './pressure';
import type { Appointment, HealthLog, Medication, MedicationLog, PressureReading } from './supabase';

const DAY = 86400000;

export type Patient = { id: string; full_name: string | null; email: string | null; phone: string | null };
export type Alert = { level: 0 | 1 | 2; text: string }; // 2 = urgent, 1 = attention, 0 = info

export type PatientSummary = {
  patient: Patient;
  last: PressureReading | null;
  avg7: { s: number; d: number; n: number } | null;
  adherence7: number | null;
  nextAppt: Appointment | null;
  alerts: Alert[];
};

export function buildAlerts(
  readings: PressureReading[],
  health: HealthLog[],
  meds: Medication[],
  logs: MedicationLog[],
): { alerts: Alert[]; avg7: PatientSummary['avg7']; adherence7: number | null } {
  const alerts: Alert[] = [];
  const now = Date.now();
  const last = readings[0];
  if (last) {
    const c = classifyPressure(last.systolic, last.diastolic);
    const recent = now - new Date(last.measured_at).getTime() < 3 * DAY;
    if (c.urgent && recent) alerts.push({ level: 2, text: `Pressão ${last.systolic}/${last.diastolic}` });
    if (now - new Date(last.measured_at).getTime() > 7 * DAY) alerts.push({ level: 0, text: 'Sem medir há mais de 7 dias' });
  } else {
    alerts.push({ level: 0, text: 'Nenhuma medição' });
  }
  const week = readings.filter((r) => now - new Date(r.measured_at).getTime() <= 7 * DAY);
  const avg7 = week.length
    ? {
        s: Math.round(week.reduce((n, r) => n + r.systolic, 0) / week.length),
        d: Math.round(week.reduce((n, r) => n + r.diastolic, 0) / week.length),
        n: week.length,
      }
    : null;
  if (avg7 && (avg7.s >= 140 || avg7.d >= 90)) alerts.push({ level: 1, text: `Média 7 dias ${avg7.s}/${avg7.d}` });

  const recentHealth = health.filter((h) => now - new Date(`${h.logged_on}T12:00:00`).getTime() <= 3 * DAY);
  const urgentSymptoms = recentHealth.flatMap((h) => h.symptoms).filter((s) => s === 'Dor no peito' || s === 'Desmaio');
  if (urgentSymptoms.length) alerts.push({ level: 2, text: [...new Set(urgentSymptoms)].join(', ') });
  const otherSymptoms = recentHealth.flatMap((h) => [...h.symptoms, ...(h.swelling ? ['Inchaço'] : [])]).filter((s) => s !== 'Dor no peito' && s !== 'Desmaio');
  if (otherSymptoms.length) alerts.push({ level: 1, text: [...new Set(otherSymptoms)].slice(0, 3).join(', ') });

  const weights = health.filter((h) => h.weight_kg != null).sort((a, b) => (a.logged_on < b.logged_on ? -1 : 1));
  if (weights.length >= 2) {
    const lastW = weights[weights.length - 1];
    const ref = weights.filter((w) => new Date(`${lastW.logged_on}T12:00:00`).getTime() - new Date(`${w.logged_on}T12:00:00`).getTime() <= 3 * DAY);
    const minW = Math.min(...ref.map((w) => Number(w.weight_kg)));
    const gain = Number(lastW.weight_kg) - minW;
    if (gain >= 2 && now - new Date(`${lastW.logged_on}T12:00:00`).getTime() <= 3 * DAY)
      alerts.push({ level: 1, text: `Peso +${gain.toFixed(1).replace('.', ',')} kg em 3 dias` });
  }

  const adherence7 = adherence(meds, logs, 7);
  if (adherence7 != null && adherence7 < 80) alerts.push({ level: 1, text: `Adesão ${adherence7}%` });

  alerts.sort((a, b) => b.level - a.level);
  return { alerts, avg7, adherence7 };
}

