import { buildAlerts } from '../doctor';
import type { HealthLog, PressureReading } from '../supabase';

const now = Date.now();
const reading = (s: number, d: number, hoursAgo: number): PressureReading => ({
  id: `${s}-${d}-${hoursAgo}`,
  user_id: 'u',
  systolic: s,
  diastolic: d,
  pulse: 70,
  note: null,
  measured_at: new Date(now - hoursAgo * 3600e3).toISOString(),
});
const day = (daysAgo: number) => {
  const d = new Date(now - daysAgo * 86400000);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const health = (daysAgo: number, over: Partial<HealthLog> = {}): HealthLog => ({
  id: `h${daysAgo}`,
  user_id: 'u',
  logged_on: day(daysAgo),
  weight_kg: null,
  symptoms: [],
  swelling: false,
  note: null,
  created_at: '',
  ...over,
});

describe('buildAlerts', () => {
  it('flags a recent crisis reading as urgent, first', () => {
    const { alerts } = buildAlerts([reading(186, 112, 2), reading(130, 80, 30)], [], [], []);
    expect(alerts[0]).toEqual({ level: 2, text: 'Pressão 186/112' });
  });

  it('does not flag an old crisis reading as urgent', () => {
    const { alerts } = buildAlerts([reading(186, 112, 24 * 5)], [], [], []);
    expect(alerts.some((a) => a.level === 2)).toBe(false);
  });

  it('warns when the 7-day average is 140/90 or more', () => {
    const { alerts, avg7 } = buildAlerts([reading(150, 92, 2), reading(140, 90, 26)], [], [], []);
    expect(avg7).toEqual({ s: 145, d: 91, n: 2 });
    expect(alerts.some((a) => a.text === 'Média 7 dias 145/91')).toBe(true);
  });

  it('flags chest pain in the diary as urgent', () => {
    const { alerts } = buildAlerts([reading(120, 80, 2)], [health(0, { symptoms: ['Dor no peito'] })], [], []);
    expect(alerts[0].level).toBe(2);
    expect(alerts[0].text).toContain('Dor no peito');
  });

  it('flags a 2 kg gain within 3 days', () => {
    const logs = [health(2, { weight_kg: 78 }), health(0, { weight_kg: 80.3 })];
    const { alerts } = buildAlerts([reading(120, 80, 2)], logs, [], []);
    expect(alerts.some((a) => a.text === 'Peso +2,3 kg em 3 dias')).toBe(true);
  });

  it('notes when the patient never measured', () => {
    const { alerts } = buildAlerts([], [], [], []);
    expect(alerts).toEqual([{ level: 0, text: 'Nenhuma medição' }]);
  });
});
