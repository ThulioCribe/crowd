import { clinic } from './clinic';

export type ApptDraft = {
  kind: 'consulta' | 'exame';
  title: string;
  date: string; // dd/mm/aaaa
  time: string; // hh:mm
  location?: string | null;
  notes?: string | null;
  patientName?: string | null;
};

/** Ready-made message asking the clinic to book a consultation or exam. */
export function appointmentMessage(d: ApptDraft): string {
  const lines = [
    `Olá! ${d.patientName?.trim() ? `Sou ${d.patientName.trim()}, paciente do ${clinic.doctorName}.` : `Sou paciente do ${clinic.doctorName}.`}`,
    `Gostaria de agendar ${d.kind === 'exame' ? 'um exame' : 'uma consulta'}:`,
    '',
    `• ${d.kind === 'exame' ? 'Exame' : 'Consulta'}: ${d.title.trim()}`,
    `• Data e horário que prefiro: ${d.date} às ${d.time}`,
  ];
  if (d.location?.trim()) lines.push(`• Local: ${d.location.trim()}`);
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
