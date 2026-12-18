import { formatKg, weightSummary, weightWeek } from '../weight';

const log = (logged_on: string, weight_kg: number | null) => ({ logged_on, weight_kg });

describe('weightSummary', () => {
  it('returns null without any weight', () => {
    expect(weightSummary([], '2026-12-18')).toBeNull();
    expect(weightSummary([log('2026-12-18', null)], '2026-12-18')).toBeNull();
  });

  it('shows the latest weight and the change since the previous one', () => {
    const s = weightSummary([log('2026-12-10', 80), log('2026-12-18', 79.4), log('2026-12-15', null)], '2026-12-18');
    expect(s).toMatchObject({ kg: 79.4, loggedOn: '2026-12-18', isToday: true, change: -0.6, rapidGain: false });
  });

  it('warns about 1 kg in a day', () => {
    expect(weightSummary([log('2026-12-17', 78), log('2026-12-18', 79)], '2026-12-18')?.rapidGain).toBe(true);
  });

  it('warns about 2 kg in 3 days', () => {
    expect(weightSummary([log('2026-12-15', 78), log('2026-12-16', 78.8), log('2026-12-18', 80)], '2026-12-18')?.rapidGain).toBe(true);
  });

  it('does not warn for a slow gain or an old weighing', () => {
    expect(weightSummary([log('2026-12-10', 78), log('2026-12-18', 80)], '2026-12-18')?.rapidGain).toBe(false);
    const old = weightSummary([log('2026-12-01', 78), log('2026-12-02', 79.5)], '2026-12-18');
    expect(old).toMatchObject({ isToday: false, rapidGain: false });
  });

  it('formats kilos with a comma', () => {
    expect(formatKg(78.5)).toBe('78,5');
    expect(formatKg(80)).toBe('80,0');
  });
});

describe('weightWeek', () => {
  it('averages the weighings of the last 7 days', () => {
    const w = weightWeek([log('2026-12-11', 90), log('2026-12-12', 80), log('2026-12-15', 79), log('2026-12-18', 78.5)], '2026-12-18');
    expect(w).toEqual({ avg: 79.2, count: 3, change: -1.5 });
  });

  it('has no change with a single weighing, and nothing without weighings', () => {
    expect(weightWeek([log('2026-12-18', 80)], '2026-12-18')).toEqual({ avg: 80, count: 1, change: null });
    expect(weightWeek([log('2026-12-01', 80)], '2026-12-18')).toBeNull();
  });
});
