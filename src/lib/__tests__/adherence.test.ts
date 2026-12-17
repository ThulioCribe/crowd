import { adherence, localDate } from '../adherence';
import type { Medication, MedicationLog } from '../supabase';

const DAY = 86400000;
const med = (over: Partial<Medication> = {}): Medication => ({
  id: 'm1',
  user_id: 'u',
  name: 'Losartana',
  dose: null,
  times: ['00:00'],
  active: true,
  created_at: new Date(Date.now() - 30 * DAY).toISOString(),
  instructions: null,
  stock: null,
  pills_per_dose: 1,
  ...over,
});
const log = (daysAgo: number, time = '00:00', medication_id = 'm1'): MedicationLog => ({
  id: `${medication_id}-${daysAgo}-${time}`,
  user_id: 'u',
  medication_id,
  scheduled_time: time,
  taken_on: localDate(new Date(Date.now() - daysAgo * DAY)),
  taken_at: new Date().toISOString(),
});

describe('adherence', () => {
  it('is null without medications', () => {
    expect(adherence([], [], 7)).toBeNull();
  });
  it('is 100% when every dose of 7 days was taken', () => {
    const logs = [0, 1, 2, 3, 4, 5, 6].map((d) => log(d));
    expect(adherence([med()], logs, 7)).toBe(100);
  });
  it('counts missing doses', () => {
    const logs = [0, 1, 2].map((d) => log(d));
    expect(adherence([med()], logs, 7)).toBe(43);
  });
  it('ignores paused medications', () => {
    expect(adherence([med({ active: false })], [], 7)).toBeNull();
  });
  it('does not count days before the medication was added', () => {
    const m = med({ created_at: new Date(Date.now() - 1 * DAY).toISOString() });
    expect(adherence([m], [log(0), log(1)], 7)).toBe(100);
  });
});
