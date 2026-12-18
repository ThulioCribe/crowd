import { clinicDate, clinicInstant, clinicTime, daySlots, type CalendarEvent } from '../clinicCalendar';

jest.mock('../supabase', () => ({ supabase: {} }));

const ev = (start: string, end: string, allDay = false): CalendarEvent => ({
  id: start,
  title: 'x',
  start: clinicInstant('2026-12-21', start).toISOString(),
  end: clinicInstant('2026-12-21', end).toISOString(),
  allDay,
  patientName: null,
  fromApp: false,
});

describe('clinic time helpers', () => {
  it('converts between clinic-local and instants', () => {
    expect(clinicInstant('2026-12-21', '09:30').toISOString()).toBe('2026-12-21T12:30:00.000Z');
    expect(clinicTime('2026-12-21T12:30:00.000Z')).toBe('09:30');
    expect(clinicDate(new Date('2026-12-22T02:00:00Z'))).toBe('2026-12-21');
  });
});

describe('daySlots', () => {
  const before = new Date('2026-12-20T12:00:00Z');

  it('lists the day every 30 minutes', () => {
    const s = daySlots('2026-12-21', [], 30, before);
    expect(s[0].time).toBe('07:00');
    expect(s[s.length - 1].time).toBe('19:00');
    expect(s).toHaveLength(25);
    expect(s.every((x) => !x.busy && !x.past)).toBe(true);
  });

  it('marks times that overlap an event for the chosen length', () => {
    const s = daySlots('2026-12-21', [ev('10:00', '11:00')], 30, before);
    const busy = s.filter((x) => x.busy).map((x) => x.time);
    expect(busy).toEqual(['10:00', '10:30']);
    const long = daySlots('2026-12-21', [ev('10:00', '11:00')], 60, before).filter((x) => x.busy).map((x) => x.time);
    expect(long).toEqual(['09:30', '10:00', '10:30']);
  });

  it('ignores all-day events and marks past times', () => {
    const s = daySlots('2026-12-21', [ev('00:00', '23:59', true)], 30, new Date('2026-12-21T12:15:00Z'));
    expect(s.some((x) => x.busy)).toBe(false);
    expect(s.find((x) => x.time === '09:00')?.past).toBe(true);
    expect(s.find((x) => x.time === '09:30')?.past).toBe(false);
  });
});
