import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { canSendFileToWhatsapp, saveFileAs, sendFileToWhatsapp } from '../../modules/clinic-share';
import { localDate } from './adherence';
import { clinicWhatsappNumber, reportFileName, reportMessage } from './clinicWhatsapp';
import { reportHtml } from './report';
import { supabase, type CarePlan, type HealthLog, type Medication, type MedicationLog, type PressureReading } from './supabase';

const DAY = 86400000;

type ReportOptions = { userId: string; fallbackName: string; days: number; readings: PressureReading[] };

/** True when this phone can open the clinic chat in WhatsApp with the PDF already attached (Android build). */
export const canSendReportToClinic = canSendFileToWhatsapp && clinicWhatsappNumber() != null;

/**
 * Loads what the report needs besides the readings already on screen and
 * builds the A4 PDF. Medications, the care plan and the diary are optional:
 * offline, the report still goes out with the pressure readings.
 */
async function buildReportPdf(opts: ReportOptions): Promise<{ uri: string; patientName: string }> {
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

  const patientName = profile?.full_name?.trim() || opts.fallbackName;
  const html = reportHtml({
    patientName,
    days: opts.days,
    readings: opts.readings,
    meds: medsData && logsData ? medsData : null,
    medLogs: logsData ?? [],
    plan,
    healthLogs: health ?? [],
  });

  // A4 at 72 dpi.
  const { uri } = await Print.printToFileAsync({ html, width: 595, height: 842 });
  return { uri, patientName };
}

async function openShareSheet(uri: string) {
  if (!(await Sharing.isAvailableAsync())) throw new Error('sharing-unavailable');
  await Sharing.shareAsync(uri, {
    mimeType: 'application/pdf',
    UTI: '.pdf', // as in the expo-print docs example
    dialogTitle: 'Enviar relatório de pressão',
  });
}

/** Builds the PDF and opens the share sheet (WhatsApp, e-mail, Files, print). */
export async function shareReportPdf(opts: ReportOptions) {
  const { uri } = await buildReportPdf(opts);
  await openShareSheet(uri);
}

/**
 * Builds the PDF and opens WhatsApp straight in the clinic chat with the file
 * attached; the patient only taps send. Without WhatsApp (or on a phone that
 * cannot do it) it falls back to the share sheet.
 */
export async function sendReportToClinic(opts: ReportOptions): Promise<'whatsapp' | 'share-sheet'> {
  const { uri, patientName } = await buildReportPdf(opts);
  const phone = clinicWhatsappNumber();
  if (phone) {
    const sent = await sendFileToWhatsapp(
      uri,
      reportFileName(patientName, localDate(new Date())),
      phone,
      'application/pdf',
      reportMessage(patientName, opts.days),
    );
    if (sent) return 'whatsapp';
  }
  await openShareSheet(uri);
  return 'share-sheet';
}

/**
 * Builds the PDF and saves it on the phone. On Android it opens the system
 * "Save as" with the file name filled in (the patient picks Downloads). Where
 * that is not available (iPhone) the share sheet has "Save to Files".
 */
export async function saveReportPdf(opts: ReportOptions): Promise<'saved' | 'cancelled' | 'share-sheet'> {
  const { uri, patientName } = await buildReportPdf(opts);
  const result = await saveFileAs(uri, reportFileName(patientName, localDate(new Date())), 'application/pdf');
  if (result !== 'unavailable') return result;
  await openShareSheet(uri);
  return 'share-sheet';
}
