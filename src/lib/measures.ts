// "Outros registros": blood glucose, heart rate, sleep and physical activity.
// Limits match the check constraint in supabase/migrations/20261218150000_health_measures.sql.
// The guidance texts are general reference values and must be reviewed by the doctor.

export type MeasureKind = 'glicemia' | 'frequencia' | 'sono' | 'atividade';

export type HealthMeasure = {
  id: string;
  user_id: string;
  kind: MeasureKind;
  value: number;
  context: string | null;
  note: string | null;
  measured_at: string;
  created_at: string;
};

type KindInfo = {
  label: string;
  short: string;
  unit: string;
  min: number;
  max: number;
  decimals: boolean;
  placeholder: string;
  hint: string;
  /** Optional choices saved in `context`. */
  contexts?: { key: string; label: string }[];
};

export const MEASURE_KINDS: Record<MeasureKind, KindInfo> = {
  glicemia: {
    label: 'Glicemia',
    short: 'Glicemia',
    unit: 'mg/dL',
    min: 20,
    max: 600,
    decimals: false,
    placeholder: '98',
    hint: 'O valor do aparelho de glicemia (ponta do dedo).',
    contexts: [
      { key: 'jejum', label: 'Em jejum' },
      { key: 'antes_refeicao', label: 'Antes de comer' },
      { key: 'depois_refeicao', label: '2 h depois de comer' },
      { key: 'outro', label: 'Outro horário' },
    ],
  },
  frequencia: {
    label: 'Frequência cardíaca',
    short: 'Batimentos',
    unit: 'bpm',
    min: 25,
    max: 250,
    decimals: false,
    placeholder: '72',
    hint: 'Batimentos por minuto, em repouso, sentado há 5 minutos.',
  },
  sono: {
    label: 'Sono',
    short: 'Sono',
    unit: 'h',
    min: 0,
    max: 16,
    decimals: true,
    placeholder: '7,5',
    hint: 'Quantas horas você dormiu na última noite.',
  },
  atividade: {
    label: 'Atividade física',
    short: 'Atividade',
    unit: 'min',
    min: 1,
    max: 600,
    decimals: false,
    placeholder: '30',
    hint: 'Quantos minutos de atividade você fez.',
    contexts: [
      { key: 'Caminhada', label: 'Caminhada' },
      { key: 'Bicicleta', label: 'Bicicleta' },
      { key: 'Hidroginástica', label: 'Hidroginástica' },
      { key: 'Musculação', label: 'Musculação' },
      { key: 'Outra', label: 'Outra' },
    ],
  },
};

export const KIND_ORDER: MeasureKind[] = ['glicemia', 'frequencia', 'sono', 'atividade'];

/** Parses what the patient typed ("7,5" or "98"); returns the number or an error message. */
export function parseMeasure(kind: MeasureKind, text: string): { value: number } | { error: string } {
  const info = MEASURE_KINDS[kind];
  const n = Number(text.trim().replace(',', '.'));
  if (!text.trim() || !Number.isFinite(n)) return { error: `Digite o valor em ${info.unit}, por exemplo ${info.placeholder}.` };
  const value = info.decimals ? Math.round(n * 10) / 10 : Math.round(n);
  if (value < info.min || value > info.max) {
    return { error: `Confira o valor: use um número entre ${info.min} e ${info.max} ${info.unit}.` };
  }
  return { value };
}

/** 7.5 -> "7,5"; 98 -> "98" */
export function formatMeasure(kind: MeasureKind, value: number): string {
  return MEASURE_KINDS[kind].decimals ? String(Math.round(value * 10) / 10).replace('.', ',') : String(Math.round(value));
}

export function contextLabel(kind: MeasureKind, context: string | null): string | null {
  if (!context) return null;
  return MEASURE_KINDS[kind].contexts?.find((c) => c.key === context)?.label ?? context;
}

export type MeasureNote = { level: 'ok' | 'warn' | 'urgent'; text: string };

/**
 * A short note after saving. General reference values only, never a diagnosis:
 * it points to the doctor or to 192, as the rest of the app does.
 */
export function assessMeasure(kind: MeasureKind, value: number, context: string | null): MeasureNote | null {
  if (kind === 'glicemia') {
    if (value < 70)
      return {
        level: 'urgent',
        text: 'Glicemia baixa (abaixo de 70). Siga a orientação do seu médico para glicemia baixa. Se tiver tremor, suor frio, confusão ou desmaio, ligue 192.',
      };
    if (value >= 300) return { level: 'urgent', text: 'Glicemia muito alta (300 ou mais). Entre em contato com o consultório hoje. Se passar mal, ligue 192.' };
    if ((context === 'jejum' && value >= 100) || value >= 200)
      return { level: 'warn', text: 'Glicemia acima do esperado. Anote as próximas medições e mostre ao seu médico.' };
    return null;
  }
  if (kind === 'frequencia') {
    if (value > 120 || value < 40)
      return {
        level: 'warn',
        text: 'Batimentos fora do comum em repouso. Descanse e meça de novo. Se tiver dor no peito, falta de ar ou desmaio, ligue 192.',
      };
    return null;
  }
  return null;
}

/** The latest measurement of each kind. */
export function latestByKind(measures: HealthMeasure[]): Partial<Record<MeasureKind, HealthMeasure>> {
  const out: Partial<Record<MeasureKind, HealthMeasure>> = {};
  for (const m of measures) {
    const cur = out[m.kind];
    if (!cur || m.measured_at > cur.measured_at) out[m.kind] = m;
  }
  return out;
}
