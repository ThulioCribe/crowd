import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { localDate } from './adherence';
import { reportHtml } from './report';
import { supabase, type CarePlan, type HealthLog, type Medication, type MedicationLog, type PressureReading } from './supabase';

const DAY = 86400000;

/**
 * Loads what the report needs besides the readings already on screen, builds
 * the A4 PDF and opens the share sheet (WhatsApp, e-mail, Files, print).
 * Medications, the care plan and the diary are optional: offline, the report
 * still goes out with the pressure readings.
 */
export async function shareReportPdf(opts: { userId: string; fallbackName: string; days: number; readings: PressureReading[] }) {
  const since = localDate(new Date(Date.now() - opts.days * DAY));
  // Each query is optional: a failure (offline) becomes null instead of stopping the report.
  const safe = <T,>(q: PromiseLike<{ data: T | null; error: unknown }>) =>
    Promise.resolve(q).then(
      (r) => (r.error ? null : r.data),
      () => null,
    );
  const [profile, medsData, logsData, plan, health] = await Promise.all([
    safe<{ full_name: string | null }>(supabase.from('profiles').select('full_name').eq('id', opts.userId).maybeSingle()),
    safe<Medication[]>(supabase.from('medications').select('*').order('created_at')),
    safe<MedicationLog[]>(supabase.from('medication_logs').select('*').gte('taken_on', since)),
    safe<CarePlan>(supabase.from('care_plans').select('*').eq('patient_id', opts.userId).maybeSingle()),
    safe<HealthLog[]>(supabase.from('health_logs').select('*').gte('logged_on', since)),
  ]);

  const html = reportHtml({
    patientName: profile?.full_name?.trim() || opts.fallbackName,
    days: opts.days,
    readings: opts.readings,
    meds: medsData && logsData ? medsData : null,
    medLogs: logsData ?? [],
    plan,
    healthLogs: health ?? [],
  });

  // A4 at 72 dpi.
  const { uri } = await Print.printToFileAsync({ html, width: 595, height: 842 });
  if (!(await Sharing.isAvailableAsync())) throw new Error('sharing-unavailable');
  await Sharing.shareAsync(uri, {
    mimeType: 'application/pdf',
    UTI: '.pdf', // as in the expo-print docs example
    dialogTitle: 'Enviar relatório de pressão',
  });
}
