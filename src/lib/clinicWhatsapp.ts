import { clinic } from './clinic';

export type ConsultRequest = {
  /** What the patient wants, e.g. "Retorno". */
  title: string;
  /** Preferred period, e.g. "Manhã". The clinic picks the date and time. */
  period?: string | null;
  notes?: string | null;
  patientName?: string | null;
};

/**
 * Ready-made message asking the clinic for a consultation. The patient does
 * not pick a date: the clinic chooses it and books it in Google Calendar,
 * which brings it into the app.
 */
export function consultRequestMessage(d: ConsultRequest): string {
  const name = d.patientName?.trim();
  const lines = [
    `Olá! ${name ? `Sou ${name}, paciente do ${clinic.doctorName}.` : `Sou paciente do ${clinic.doctorName}.`}`,
    'Gostaria de agendar uma consulta:',
    '',
    `• ${d.title.trim()}`,
  ];
  if (d.period?.trim()) lines.push(`• Período que prefiro: ${d.period.trim().toLowerCase()}`);
  if (d.notes?.trim()) lines.push(`• Observações: ${d.notes.trim()}`);
  lines.push('', 'Enviado pelo app Ritmo.');
  return lines.join('\n');
}

/** wa.me link to the clinic with the message filled in, or null when no number is set. */
export function clinicWhatsappUrl(text: string, number: string = clinic.whatsapp): string | null {
  const digits = number.replace(/\D/g, '');
  if (digits.length < 10) return null;
  const full = digits.startsWith('55') && digits.length >= 12 ? digits : `55${digits}`;
  return `https://wa.me/${full}?text=${encodeURIComponent(text)}`;
}
