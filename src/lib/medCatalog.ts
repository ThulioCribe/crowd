// Quick-pick names for the "Novo remédio" form. Only names and drug class are
// offered; the dose always comes from the patient's own prescription.
// Review this list with the doctor before release.
export type CatalogMed = { name: string; kind: string };

// Ten of the most common prescriptions after a stent, cardiac surgery or
// heart transplant.
export const COMMON_MEDS: CatalogMed[] = [
  { name: 'AAS (ácido acetilsalicílico)', kind: 'Antiagregante' },
  { name: 'Clopidogrel', kind: 'Antiagregante' },
  { name: 'Ticagrelor', kind: 'Antiagregante' },
  { name: 'Atorvastatina', kind: 'Colesterol' },
  { name: 'Rosuvastatina', kind: 'Colesterol' },
  { name: 'Metoprolol', kind: 'Betabloqueador' },
  { name: 'Carvedilol', kind: 'Betabloqueador' },
  { name: 'Losartana', kind: 'Pressão' },
  { name: 'Enalapril', kind: 'Pressão' },
  { name: 'Tacrolimo', kind: 'Imunossupressor (transplante)' },
];

// Larger list used for suggestions while typing.
export const MED_CATALOG: CatalogMed[] = [
  ...COMMON_MEDS,
  { name: 'Prasugrel', kind: 'Antiagregante' },
  { name: 'Sinvastatina', kind: 'Colesterol' },
  { name: 'Ezetimiba', kind: 'Colesterol' },
  { name: 'Bisoprolol', kind: 'Betabloqueador' },
  { name: 'Propranolol', kind: 'Betabloqueador' },
  { name: 'Ramipril', kind: 'Pressão' },
  { name: 'Valsartana', kind: 'Pressão' },
  { name: 'Sacubitril + Valsartana', kind: 'Insuficiência cardíaca' },
  { name: 'Anlodipino', kind: 'Pressão' },
  { name: 'Hidroclorotiazida', kind: 'Diurético' },
  { name: 'Furosemida', kind: 'Diurético' },
  { name: 'Espironolactona', kind: 'Diurético' },
  { name: 'Dapagliflozina', kind: 'Insuficiência cardíaca' },
  { name: 'Empagliflozina', kind: 'Insuficiência cardíaca' },
  { name: 'Amiodarona', kind: 'Ritmo cardíaco' },
  { name: 'Digoxina', kind: 'Insuficiência cardíaca' },
  { name: 'Isossorbida', kind: 'Angina' },
  { name: 'Varfarina', kind: 'Anticoagulante' },
  { name: 'Rivaroxabana', kind: 'Anticoagulante' },
  { name: 'Apixabana', kind: 'Anticoagulante' },
  { name: 'Dabigatrana', kind: 'Anticoagulante' },
  { name: 'Micofenolato', kind: 'Imunossupressor (transplante)' },
  { name: 'Ciclosporina', kind: 'Imunossupressor (transplante)' },
  { name: 'Everolimo', kind: 'Imunossupressor (transplante)' },
  { name: 'Prednisona', kind: 'Corticoide' },
  { name: 'Pantoprazol', kind: 'Proteção do estômago' },
  { name: 'Omeprazol', kind: 'Proteção do estômago' },
  { name: 'Metformina', kind: 'Diabetes' },
];

const fold = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

export function searchMeds(query: string, limit = 5): CatalogMed[] {
  const q = fold(query.trim());
  if (q.length < 2) return [];
  const starts = MED_CATALOG.filter((m) => fold(m.name).startsWith(q));
  const contains = MED_CATALOG.filter((m) => !fold(m.name).startsWith(q) && fold(m.name).includes(q));
  return [...starts, ...contains].slice(0, limit);
}
