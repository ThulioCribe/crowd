import { supabase } from './supabase';

export type AccessAction = 'abriu_ficha' | 'viu_lista' | 'abriu_documento' | 'enviou_documento' | 'editou_plano';

/** Records a clinic-side access to a patient's data (LGPD). Best effort: never blocks the screen. */
export function logAccess(patientId: string | null, action: AccessAction) {
  supabase.rpc('log_access', { p_patient: patientId, p_action: action }).then(({ error }) => {
    if (error) console.warn('[access log]', error.message);
  });
}

export const ACCESS_LABEL: Record<AccessAction, string> = {
  abriu_ficha: 'abriu sua ficha',
  viu_lista: 'viu a lista de pacientes',
  abriu_documento: 'abriu um documento seu',
  enviou_documento: 'enviou um documento para você',
  editou_plano: 'atualizou seu plano de cuidado',
};
