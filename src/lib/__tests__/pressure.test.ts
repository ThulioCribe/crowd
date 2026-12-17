import { classifyPressure, isPlausibleReading } from '../pressure';

describe('classifyPressure (Diretriz Brasileira de Hipertensão 2020)', () => {
  it.each([
    [115, 75, 'Ótima', false],
    [120, 79, 'Normal', false],
    [129, 84, 'Normal', false],
    [130, 80, 'Pré-hipertensão', false],
    [125, 85, 'Pré-hipertensão', false],
    [140, 85, 'Hipertensão estágio 1', false],
    [135, 90, 'Hipertensão estágio 1', false],
    [160, 95, 'Hipertensão estágio 2', false],
    [150, 100, 'Hipertensão estágio 2', false],
    [180, 100, 'Hipertensão estágio 3', true],
    [170, 110, 'Hipertensão estágio 3', true],
  ])('%i/%i → %s', (s, d, label, urgent) => {
    const c = classifyPressure(s, d);
    expect(c.label).toBe(label);
    expect(c.urgent).toBe(urgent);
  });

  it('uses the higher category when systolic and diastolic disagree', () => {
    expect(classifyPressure(118, 95).label).toBe('Hipertensão estágio 1');
  });
});

describe('isPlausibleReading', () => {
  it('accepts normal readings, with or without pulse', () => {
    expect(isPlausibleReading(120, 80)).toBe(true);
    expect(isPlausibleReading(120, 80, 72)).toBe(true);
  });
  it.each([
    [80, 120, null],
    [120, 120, null],
    [400, 80, null],
    [120, 10, null],
    [120.5, 80, null],
    [120, 80, 300],
    [120, 80, 0],
  ])('rejects %p/%p pulse %p', (s, d, p) => {
    expect(isPlausibleReading(s, d, p)).toBe(false);
  });
});
