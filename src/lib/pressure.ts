// Office blood pressure categories from the 2020 Brazilian Hypertension
// Guideline (SBC). Shown to the patient for orientation only.
export type PressureCategory = {
  label: string;
  color: string;
  urgent: boolean;
};

export function classifyPressure(systolic: number, diastolic: number): PressureCategory {
  const level = (s: number, d: number) => systolic >= s || diastolic >= d;
  if (level(180, 110)) return { label: 'Hipertensão estágio 3', color: '#8E1020', urgent: true };
  if (level(160, 100)) return { label: 'Hipertensão estágio 2', color: '#C62839', urgent: false };
  if (level(140, 90)) return { label: 'Hipertensão estágio 1', color: '#E0662B', urgent: false };
  if (level(130, 85)) return { label: 'Pré-hipertensão', color: '#C99A06', urgent: false };
  if (level(120, 80)) return { label: 'Normal', color: '#2E8B57', urgent: false };
  return { label: 'Ótima', color: '#2E8B57', urgent: false };
}

export function isPlausibleReading(systolic: number, diastolic: number, pulse?: number | null) {
  if (!Number.isInteger(systolic) || systolic < 50 || systolic > 300) return false;
  if (!Number.isInteger(diastolic) || diastolic < 30 || diastolic > 200) return false;
  if (diastolic >= systolic) return false;
  if (pulse != null && (!Number.isInteger(pulse) || pulse < 20 || pulse > 250)) return false;
  return true;
}
