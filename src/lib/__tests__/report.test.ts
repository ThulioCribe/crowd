import { escapeHtml, reportHtml, summarizeReport, type ReportInput } from '../report';
import type { CarePlan, PressureReading } from '../supabase';

const NOW = new Date(2026, 11, 17, 20, 0);
const HOUR = 3600000;

let n = 0;
const reading = (hoursAgo: number, systolic: number, diastolic: number, extra: Partial<PressureReading> = {}): PressureReading => ({
  id: `r${n++}`,
  user_id: 'u',
  systolic,
  diastolic,
  pulse: 70,
  measured_at: new Date(NOW.getTime() - hoursAgo * HOUR).toISOString(),
  note: null,
  ...extra,
});

const plan: CarePlan = {
  patient_id: 'u',
  target_systolic: 130,
  target_diastolic: 80,
  target_weight_kg: null,
  measure_freq: null,
  instructions: null,
  updated_at: NOW.toISOString(),
};

const input = (over: Partial<ReportInput> = {}): ReportInput => ({
  patientName: 'Maria',
  days: 30,
  readings: [],
  meds: [],
  medLogs: [],
  plan: null,
  healthLogs: [],
  now: NOW,
  ...over,
});

describe('summarizeReport', () => {
  it('keeps only readings inside the period, oldest first', () => {
    const s = summarizeReport(input({ readings: [reading(1, 120, 80), reading(24 * 40, 150, 95), reading(48, 130, 85)] }));
    expect(s.count).toBe(2);
    expect(s.readings.map((r) => r.systolic)).toEqual([130, 120]);
  });

  it('averages, finds extremes and splits morning and evening', () => {
    const readings = [
      reading(12, 140, 90), // 08:00
      reading(36, 120, 80), // 08:00 the day before
      reading(0, 150, 100, { pulse: 80 }), // 20:00
    ];
    const s = summarizeReport(input({ readings }));
    expect(s.average).toEqual({ systolic: 137, diastolic: 90, count: 3 });
    expect(s.pulseAverage).toBe(73);
    expect(s.highest?.systolic).toBe(150);
    expect(s.lowest?.systolic).toBe(120);
    expect(s.morning).toEqual({ systolic: 130, diastolic: 85, count: 2 });
    expect(s.evening).toEqual({ systolic: 150, diastolic: 100, count: 1 });
    expect(s.daysMeasured).toBe(2); // 08:00 and 20:00 today, 08:00 yesterday
  });

  it('counts readings within the doctor target', () => {
    const readings = [reading(1, 125, 78), reading(2, 128, 82), reading(3, 140, 79), reading(4, 118, 70)];
    expect(summarizeReport(input({ readings, plan })).inTarget).toBe(50);
    expect(summarizeReport(input({ readings })).inTarget).toBeNull();
  });

  it('counts urgent readings and orders categories by severity', () => {
    const s = summarizeReport(input({ readings: [reading(1, 185, 100), reading(2, 115, 75), reading(3, 145, 92)] }));
    expect(s.urgentCount).toBe(1);
    expect(s.categories.map((c) => c.label)).toEqual(['Ótima', 'Hipertensão estágio 1', 'Hipertensão estágio 3']);
  });

  it('marks medications as unavailable when they could not be loaded', () => {
    expect(summarizeReport(input({ meds: null })).meds).toBeNull();
  });
});

describe('reportHtml', () => {
  it('escapes what the patient typed', () => {
    const html = reportHtml(input({ patientName: '<b>Zé</b>', readings: [reading(1, 120, 80, { note: '<script>x</script>' })] }));
    expect(html).not.toContain('<script>x');
    expect(html).toContain('&lt;b&gt;Zé&lt;/b&gt;');
  });

  it('draws the chart only with two readings or more', () => {
    expect(reportHtml(input({ readings: [reading(1, 120, 80)] }))).not.toContain('<svg');
    expect(reportHtml(input({ readings: [reading(1, 120, 80), reading(30, 130, 85)] }))).toContain('<svg');
  });

  it('shows the target and the urgent warning', () => {
    const html = reportHtml(input({ plan, readings: [reading(1, 190, 115), reading(30, 130, 85)] }));
    expect(html).toContain('130/80 mmHg');
    expect(html).toContain('1 medição de 180/110');
  });
});

describe('escapeHtml', () => {
  it('escapes the five special characters', () => {
    expect(escapeHtml(`<a href="x">'&'</a>`)).toBe('&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;');
  });
});
