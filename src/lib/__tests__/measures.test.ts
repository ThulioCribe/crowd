import { assessMeasure, contextLabel, formatMeasure, latestByKind, parseMeasure, type HealthMeasure } from '../measures';

describe('parseMeasure', () => {
  it('accepts a comma for sleep and rounds whole-number kinds', () => {
    expect(parseMeasure('sono', '7,5')).toEqual({ value: 7.5 });
    expect(parseMeasure('glicemia', '98')).toEqual({ value: 98 });
    expect(parseMeasure('frequencia', '72.4')).toEqual({ value: 72 });
  });

  it('refuses empty, non-numeric and out-of-range values (same limits as the database)', () => {
    expect(parseMeasure('glicemia', '')).toHaveProperty('error');
    expect(parseMeasure('glicemia', 'abc')).toHaveProperty('error');
    expect(parseMeasure('glicemia', '601')).toHaveProperty('error');
    expect(parseMeasure('frequencia', '20')).toHaveProperty('error');
    expect(parseMeasure('sono', '17')).toHaveProperty('error');
    expect(parseMeasure('atividade', '0')).toHaveProperty('error');
  });
});

describe('formatMeasure and contextLabel', () => {
  it('formats like the rest of the app', () => {
    expect(formatMeasure('sono', 7.5)).toBe('7,5');
    expect(formatMeasure('glicemia', 98)).toBe('98');
    expect(contextLabel('glicemia', 'jejum')).toBe('Em jejum');
    expect(contextLabel('atividade', 'Caminhada')).toBe('Caminhada');
    expect(contextLabel('sono', null)).toBeNull();
  });
});

describe('assessMeasure', () => {
  it('flags low and very high glucose as urgent', () => {
    expect(assessMeasure('glicemia', 65, 'jejum')?.level).toBe('urgent');
    expect(assessMeasure('glicemia', 320, null)?.level).toBe('urgent');
  });

  it('flags fasting glucose of 100 or more, and any glucose of 200 or more', () => {
    expect(assessMeasure('glicemia', 105, 'jejum')?.level).toBe('warn');
    expect(assessMeasure('glicemia', 150, 'depois_refeicao')).toBeNull();
    expect(assessMeasure('glicemia', 210, 'depois_refeicao')?.level).toBe('warn');
    expect(assessMeasure('glicemia', 90, 'jejum')).toBeNull();
  });

  it('flags resting heart rate above 120 or below 40, and says nothing about sleep or activity', () => {
    expect(assessMeasure('frequencia', 130, null)?.level).toBe('warn');
    expect(assessMeasure('frequencia', 38, null)?.level).toBe('warn');
    expect(assessMeasure('frequencia', 70, null)).toBeNull();
    expect(assessMeasure('sono', 4, null)).toBeNull();
    expect(assessMeasure('atividade', 30, null)).toBeNull();
  });
});

describe('latestByKind', () => {
  const m = (id: string, kind: HealthMeasure['kind'], measured_at: string): HealthMeasure => ({
    id, user_id: 'u', kind, value: 1, context: null, note: null, measured_at, created_at: measured_at,
  });

  it('keeps the newest measurement of each kind', () => {
    const latest = latestByKind([
      m('a', 'glicemia', '2026-12-17T08:00:00Z'),
      m('b', 'glicemia', '2026-12-18T08:00:00Z'),
      m('c', 'sono', '2026-12-16T07:00:00Z'),
    ]);
    expect(latest.glicemia?.id).toBe('b');
    expect(latest.sono?.id).toBe('c');
    expect(latest.frequencia).toBeUndefined();
  });
});
