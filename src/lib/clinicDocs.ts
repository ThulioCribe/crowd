import { Linking } from 'react-native';
import { supabase, type ClinicDocument, type PatientRequest } from './supabase';

export const DOC_KIND_LABEL: Record<ClinicDocument['kind'], string> = {
  receita: 'Receita',
  exame: 'Pedido de exame',
  atestado: 'Atestado',
  outro: 'Documento',
};

export const REQUEST_KIND_LABEL: Record<PatientRequest['kind'], string> = {
  retorno: 'Marcar retorno',
  receita: 'Renovar receita',
  exame: 'Pedido de exame',
  outro: 'Outro assunto',
};

export const REQUEST_STATUS: Record<PatientRequest['status'], { label: string; color: string; bg: string }> = {
  aberto: { label: 'Recebido', color: '#6B4100', bg: '#FFF4E0' },
  em_andamento: { label: 'Em andamento', color: '#1F5FA8', bg: '#E8F0FB' },
  concluido: { label: 'Concluído', color: '#1E5535', bg: '#EAF3EC' },
};

/** Opens a stored document through a short-lived private link. */
export async function openDocument(doc: ClinicDocument): Promise<string | null> {
  const { data, error } = await supabase.storage.from('documents').createSignedUrl(doc.file_path, 300);
  if (error || !data?.signedUrl) return 'Não foi possível abrir o documento. Verifique a internet.';
  await Linking.openURL(data.signedUrl);
  return null;
}

/** Active notices: no end date, or end date today or later. */
export function activeNotices<T extends { expires_on: string | null }>(list: T[]) {
  const d = new Date();
  const today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  return list.filter((n) => !n.expires_on || n.expires_on >= today);
}
