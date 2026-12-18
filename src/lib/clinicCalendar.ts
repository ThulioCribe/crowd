// Booking from the clinic area: the doctor or the secretary books a patient
// in the clinic Google Calendar (Edge Function clinic-calendar).
import { supabase } from './supabase';

export type CalendarEvent = {
  id: string;
  title: string;
  start: string;
  end: string;
  allDay: boolean;
  patientName: string | null;
  fromApp: boolean;
};

export type BookingPatient = { id: string; full_name: string | null; email: string | null; phone: string | null };

export type BookingKind = 'consulta' | 'exame';

export type Slot = { time: string; busy: boolean; past: boolean };

/** The clinic is in Brazil (no daylight saving time since 2019). */
export const CLINIC_OFFSET = '-03:00';

/** Instant of a clinic-local date ('YYYY-MM-DD') and time ('HH:MM'). */
export const clinicInstant = (date: string, time: string) => new Date(`${date}T${time}:00${CLINIC_OFFSET}`);

/** Clinic-local 'HH:MM' of an instant. */
export function clinicTime(iso: string) {
  const d = new Date(new Date(iso).getTime() - 3 * 3600000);
  return `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`;
}

/** Clinic-local 'YYYY-MM-DD' of an instant. */
export function clinicDate(d: Date) {
  return new Date(d.getTime() - 3 * 3600000).toISOString().slice(0, 10);
}

/**
 * Start times of one day, every `step` minutes from `from` to `to` (last start),
 * marking those that overlap a timed event for `minutes` or that already passed.
 * All-day events (holidays, reminders) do not block times.
 */
export function daySlots(date: string, events: CalendarEvent[], minutes: number, now: Date, from = '07:00', to = '19:00', step = 30): Slot[] {
  const timed = events.filter((e) => !e.allDay).map((e) => [new Date(e.start).getTime(), new Date(e.end).getTime()] as const);
  const [fh, fm] = from.split(':').map(Number);
  const [th, tm] = to.split(':').map(Number);
  const out: Slot[] = [];
  for (let m = fh * 60 + fm; m <= th * 60 + tm; m += step) {
    const time = `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
    const start = clinicInstant(date, time).getTime();
    const end = start + minutes * 60000;
    out.push({ time, busy: timed.some(([s, e]) => s < end && e > start), past: start < now.getTime() });
  }
  return out;
}

export type CalendarError = 'not_configured' | 'forbidden' | 'no_write_permission' | 'busy' | 'past' | 'patient_not_found' | 'not_found' | 'bad_link' | 'failed' | 'offline';

async function call<T>(body: Record<string, unknown>): Promise<{ data?: T; error?: CalendarError; clash?: string[] }> {
  const { data, error } = await supabase.functions.invoke('clinic-calendar', { body });
  if (error) {
    // Non-2xx answers carry the reason in the body.
    const ctx = (error as { context?: Response }).context;
    if (ctx && typeof ctx.json === 'function') {
      try {
        const b = await ctx.json();
        return { error: (b?.error as CalendarError) ?? 'failed', clash: b?.with };
      } catch {
        return { error: 'failed' };
      }
    }
    return { error: 'offline' };
  }
  if (data?.error) return { error: data.error as CalendarError };
  return { data: data as T };
}

export const calendarDay = (from: string, days = 1) => call<{ events: CalendarEvent[] }>({ action: 'list', from, days });
export const bookingPatients = () => call<{ patients: BookingPatient[] }>({ action: 'patients' });
export const bookPatient = (b: {
  patientId: string;
  date: string;
  time: string;
  minutes: number;
  kind: BookingKind;
  title?: string;
  notes?: string;
  /** Online appointment; without meetUrl, Google is asked for a Meet link. */
  online?: boolean;
  meetUrl?: string;
  force?: boolean;
}) => call<{ ok: true; eventId: string; meetUrl: string | null; meetMissing: boolean }>({ action: 'create', ...b });

/** New time for a clinic appointment (keeps its length). */
export const moveAppointment = (b: { appointmentId: string; date: string; time: string; force?: boolean }) => call<{ ok: true }>({ action: 'move', ...b });
/** Removes a clinic appointment from Google Calendar and from the patient's app. */
export const cancelAppointment = (appointmentId: string) => call<{ ok: true }>({ action: 'cancel', appointmentId });

export const CALENDAR_ERRORS: Record<CalendarError, string> = {
  not_configured: 'A agenda do Google ainda não está ligada ao app.',
  forbidden: 'Entre de novo com a verificação em duas etapas para usar a agenda.',
  no_write_permission:
    'O app ainda não tem permissão para marcar na agenda do Google. Nas configurações da agenda, em "Compartilhar com pessoas específicas", mude a permissão da conta de serviço (termina em iam.gserviceaccount.com) para "Fazer alterações nos eventos".',
  busy: 'Esse horário já tem um compromisso na agenda.',
  past: 'Esse horário já passou. Escolha outro.',
  patient_not_found: 'Paciente não encontrado. Atualize a lista e tente de novo.',
  not_found: 'Essa consulta não está mais na agenda do Google. Atualize a agenda.',
  bad_link: 'O link da videochamada precisa começar com https://. Confira e tente de novo.',
  failed: 'Não foi possível falar com a agenda do Google. Tente de novo em instantes.',
  offline: 'Sem conexão com a internet. Tente de novo quando estiver on-line.',
};
