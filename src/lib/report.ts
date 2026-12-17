// Blood pressure report for the patient to hand or send to the doctor.
// Pure functions: the screen loads the data, these build the numbers and the
// HTML that expo-print turns into an A4 PDF.
import { adherence } from './adherence';
import { clinic, registryLine } from './clinic';
import { classifyPressure } from './pressure';
import type { CarePlan, HealthLog, Medication, MedicationLog, PressureReading } from './supabase';

const DAY = 86400000;

export type ReportInput = {
  patientName: string;
  days: number;
  readings: PressureReading[];
  /** null when the medications could not be loaded (for example, offline). */
  meds: Medication[] | null;
  medLogs: MedicationLog[];
  plan: CarePlan | null;
  healthLogs: HealthLog[];
  now?: Date;
};

type Avg = { systolic: number; diastolic: number; count: number } | null;

export type ReportSummary = {
  from: Date;
  to: Date;
  readings: PressureReading[]; // oldest first, inside the period
  count: number;
  daysMeasured: number;
  average: Avg;
  pulseAverage: number | null;
  highest: PressureReading | null;
  lowest: PressureReading | null;
  morning: Avg;
  evening: Avg;
  /** Share of readings at or below the doctor's target, when there is one. */
  inTarget: number | null;
  categories: { label: string; color: string; count: number }[];
  urgentCount: number;
  meds: { name: string; dose: string | null; times: string[]; adherence: number | null }[] | null;
  overallAdherence: number | null;
  weightFirst: HealthLog | null;
  weightLast: HealthLog | null;
  symptomDays: { day: string; symptoms: string[] }[];
};

function average(list: PressureReading[]): Avg {
  if (!list.length) return null;
  const sum = (k: 'systolic' | 'diastolic') => list.reduce((n, r) => n + r[k], 0);
  return { systolic: Math.round(sum('systolic') / list.length), diastolic: Math.round(sum('diastolic') / list.length), count: list.length };
}

export function summarizeReport(input: ReportInput): ReportSummary {
  const to = input.now ?? new Date();
  const from = new Date(to.getTime() - input.days * DAY);
  const readings = input.readings
    .filter((r) => {
      const t = new Date(r.measured_at).getTime();
      return t >= from.getTime() && t <= to.getTime();
    })
    .sort((a, b) => (a.measured_at < b.measured_at ? -1 : 1));

  const hour = (r: PressureReading) => new Date(r.measured_at).getHours();
  const pulses = readings.filter((r) => r.pulse != null).map((r) => r.pulse as number);
  const bySys = readings.slice().sort((a, b) => b.systolic - a.systolic || b.diastolic - a.diastolic);

  const plan = input.plan;
  const tS = plan?.target_systolic ?? null;
  const tD = plan?.target_diastolic ?? null;
  const inTarget =
    readings.length && (tS != null || tD != null)
      ? Math.round(
          (readings.filter((r) => (tS == null || r.systolic <= tS) && (tD == null || r.diastolic <= tD)).length / readings.length) * 100,
        )
      : null;

  const catMap = new Map<string, { label: string; color: string; count: number }>();
  let urgentCount = 0;
  for (const r of readings) {
    const c = classifyPressure(r.systolic, r.diastolic);
    if (c.urgent) urgentCount++;
    const cur = catMap.get(c.label) ?? { label: c.label, color: c.color, count: 0 };
    cur.count++;
    catMap.set(c.label, cur);
  }
  const order = ['Ótima', 'Normal', 'Pré-hipertensão', 'Hipertensão estágio 1', 'Hipertensão estágio 2', 'Hipertensão estágio 3'];
  const categories = [...catMap.values()].sort((a, b) => order.indexOf(a.label) - order.indexOf(b.label));

  const active = input.meds?.filter((m) => m.active) ?? null;
  const meds = active
    ? active.map((m) => ({ name: m.name, dose: m.dose, times: m.times, adherence: adherence([m], input.medLogs, input.days) }))
    : null;

  const fromDay = localDay(from);
  const logs = input.healthLogs.filter((h) => h.logged_on >= fromDay).sort((a, b) => (a.logged_on < b.logged_on ? -1 : 1));
  const weights = logs.filter((h) => h.weight_kg != null);

  return {
    from,
    to,
    readings,
    count: readings.length,
    daysMeasured: new Set(readings.map((r) => localDay(new Date(r.measured_at)))).size,
    average: average(readings),
    pulseAverage: pulses.length ? Math.round(pulses.reduce((a, b) => a + b, 0) / pulses.length) : null,
    highest: bySys[0] ?? null,
    lowest: bySys[bySys.length - 1] ?? null,
    morning: average(readings.filter((r) => hour(r) >= 5 && hour(r) < 12)),
    evening: average(readings.filter((r) => hour(r) >= 18 || hour(r) < 5)),
    inTarget,
    categories,
    urgentCount,
    meds,
    overallAdherence: active ? adherence(active, input.medLogs, input.days) : null,
    weightFirst: weights[0] ?? null,
    weightLast: weights.length > 1 ? weights[weights.length - 1] : null,
    symptomDays: logs.filter((h) => h.symptoms.length > 0).map((h) => ({ day: h.logged_on, symptoms: h.symptoms })),
  };
}

function localDay(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function escapeHtml(s: string) {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

const fmtDate = (d: Date) => d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
const fmtDateTime = (iso: string) => {
  const d = new Date(iso);
  return `${d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })} ${d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`;
};
const fmtDay = (day: string) => {
  const [y, m, d] = day.split('-');
  return `${d}/${m}/${y}`;
};
const pa = (a: Avg) => (a ? `${a.systolic}/${a.diastolic}` : '—');

/** Line chart of the readings as inline SVG, with the doctor's target when there is one. */
export function chartSvg(s: ReportSummary, plan: CarePlan | null) {
  const W = 680;
  const H = 220;
  const L = 36;
  const R = 8;
  const T = 10;
  const B = 24;
  const pts = s.readings;
  if (pts.length < 2) return '';
  const values = pts.flatMap((r) => [r.systolic, r.diastolic]);
  const lo = Math.min(60, Math.floor((Math.min(...values) - 10) / 20) * 20);
  const hi = Math.max(160, Math.ceil((Math.max(...values) + 10) / 20) * 20);
  const t0 = s.from.getTime();
  const span = s.to.getTime() - t0 || 1;
  const x = (iso: string) => L + ((new Date(iso).getTime() - t0) / span) * (W - L - R);
  const y = (v: number) => T + (1 - (v - lo) / (hi - lo)) * (H - T - B);
  const line = (k: 'systolic' | 'diastolic') => pts.map((r) => `${x(r.measured_at).toFixed(1)},${y(r[k]).toFixed(1)}`).join(' ');

  const grid: string[] = [];
  for (let v = lo; v <= hi; v += 20) {
    grid.push(`<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="#ECE6E4" stroke-width="1"/>`);
    grid.push(`<text x="${L - 6}" y="${y(v) + 4}" font-size="10" fill="#7A7272" text-anchor="end">${v}</text>`);
  }
  const ticks = 4;
  for (let i = 0; i <= ticks; i++) {
    const d = new Date(t0 + (span * i) / ticks);
    const tx = L + ((W - L - R) * i) / ticks;
    const anchor = i === 0 ? 'start' : i === ticks ? 'end' : 'middle';
    grid.push(`<text x="${tx}" y="${H - 6}" font-size="10" fill="#7A7272" text-anchor="${anchor}">${d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })}</text>`);
  }
  const target = (v: number | null | undefined) =>
    v != null && v > lo && v < hi
      ? `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="#2E7D4F" stroke-width="1.2" stroke-dasharray="5 4"/>`
      : '';
  const dots = (k: 'systolic' | 'diastolic', color: string) =>
    pts.length <= 120 ? pts.map((r) => `<circle cx="${x(r.measured_at).toFixed(1)}" cy="${y(r[k]).toFixed(1)}" r="2.4" fill="${color}"/>`).join('') : '';

  return `<svg viewBox="0 0 ${W} ${H}" width="100%" xmlns="http://www.w3.org/2000/svg">
    ${grid.join('')}
    ${target(plan?.target_systolic)}${target(plan?.target_diastolic)}
    <polyline points="${line('systolic')}" fill="none" stroke="#C62839" stroke-width="2"/>
    <polyline points="${line('diastolic')}" fill="none" stroke="#1F5FA8" stroke-width="2"/>
    ${dots('systolic', '#C62839')}${dots('diastolic', '#1F5FA8')}
  </svg>`;
}

export function reportHtml(input: ReportInput, s: ReportSummary = summarizeReport(input)) {
  const e = escapeHtml;
  const plan = input.plan;
  const targetText =
    plan && (plan.target_systolic != null || plan.target_diastolic != null)
      ? `${plan.target_systolic ?? '—'}/${plan.target_diastolic ?? '—'} mmHg`
      : null;

  const stat = (label: string, value: string, sub = '') =>
    `<div class="stat"><div class="sl">${label}</div><div class="sv">${value}</div>${sub ? `<div class="ss">${sub}</div>` : ''}</div>`;

  const stats = [
    stat('Média do período', `${pa(s.average)}`, `mmHg · ${s.count} medições`),
    stat('Batimentos (média)', s.pulseAverage != null ? `${s.pulseAverage}` : '—', 'por minuto'),
    stat('Manhã', pa(s.morning), s.morning ? `${s.morning.count} medições, 5h–12h` : 'sem medições'),
    stat('Noite', pa(s.evening), s.evening ? `${s.evening.count} medições, após 18h` : 'sem medições'),
    stat('Maior', s.highest ? `${s.highest.systolic}/${s.highest.diastolic}` : '—', s.highest ? fmtDateTime(s.highest.measured_at) : ''),
    stat('Menor', s.lowest ? `${s.lowest.systolic}/${s.lowest.diastolic}` : '—', s.lowest ? fmtDateTime(s.lowest.measured_at) : ''),
  ];
  if (targetText) stats.push(stat('Dentro da meta', s.inTarget != null ? `${s.inTarget}%` : '—', `meta ${targetText}`));
  if (s.overallAdherence != null) stats.push(stat('Remédios tomados', `${s.overallAdherence}%`, 'das doses previstas'));

  const cats = s.categories
    .map((c) => `<span class="cat"><i style="background:${c.color}"></i>${e(c.label)}: <b>${c.count}</b></span>`)
    .join('');

  const chart = chartSvg(s, plan);
  const chartBlock = chart
    ? `<section><h2>Evolução</h2>${chart}
       <div class="legend"><span><i style="background:#C62839"></i>Máxima (sistólica)</span><span><i style="background:#1F5FA8"></i>Mínima (diastólica)</span>${
         targetText ? '<span><i class="dash"></i>Meta do médico</span>' : ''
       }</div></section>`
    : '';

  const medsBlock =
    s.meds === null
      ? `<section><h2>Remédios</h2><p class="muted">Não foi possível carregar os remédios (sem internet).</p></section>`
      : s.meds.length
        ? `<section><h2>Remédios em uso</h2><table><thead><tr><th>Remédio</th><th>Dose</th><th>Horários</th><th class="r">Doses tomadas</th></tr></thead><tbody>${s.meds
            .map(
              (m) =>
                `<tr><td>${e(m.name)}</td><td>${e(m.dose ?? '—')}</td><td>${e(m.times.join(', '))}</td><td class="r">${
                  m.adherence != null ? `${m.adherence}%` : '—'
                }</td></tr>`,
            )
            .join('')}</tbody></table><p class="muted small">Conforme marcado pelo paciente no app ("Tomei").</p></section>`
        : '';

  const weight =
    s.weightFirst || s.symptomDays.length
      ? `<section><h2>Diário</h2>${
          s.weightFirst
            ? `<p>Peso: <b>${s.weightFirst.weight_kg} kg</b> em ${fmtDay(s.weightFirst.logged_on)}${
                s.weightLast
                  ? ` → <b>${s.weightLast.weight_kg} kg</b> em ${fmtDay(s.weightLast.logged_on)} (${formatDelta(
                      (s.weightLast.weight_kg as number) - (s.weightFirst.weight_kg as number),
                    )})`
                  : ''
              }</p>`
            : ''
        }${
          s.symptomDays.length
            ? `<p>Sintomas anotados:</p><ul>${s.symptomDays
                .slice(-15)
                .map((d) => `<li>${fmtDay(d.day)}: ${e(d.symptoms.join(', '))}</li>`)
                .join('')}</ul>`
            : ''
        }</section>`
      : '';

  const rows = s.readings
    .slice()
    .reverse()
    .map((r) => {
      const c = classifyPressure(r.systolic, r.diastolic);
      return `<tr><td>${fmtDateTime(r.measured_at)}</td><td class="b">${r.systolic}/${r.diastolic}</td><td>${r.pulse ?? '—'}</td><td><i class="dot" style="background:${c.color}"></i>${e(
        c.label,
      )}</td><td>${e(r.note ?? '')}</td></tr>`;
    })
    .join('');

  return `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"/>
<meta name="viewport" content="width=device-width, initial-scale=1"/>
<style>
  @page { size: A4; margin: 14mm 12mm; }
  * { box-sizing: border-box; }
  body { font-family: -apple-system, 'Helvetica Neue', Roboto, Arial, sans-serif; color: #1D1A1A; font-size: 11px; margin: 0; }
  header { border-bottom: 3px solid #C62839; padding-bottom: 8px; margin-bottom: 12px; display: flex; justify-content: space-between; align-items: flex-end; }
  h1 { font-size: 20px; margin: 0; color: #8E1020; }
  h2 { font-size: 13px; margin: 0 0 6px; color: #8E1020; text-transform: uppercase; letter-spacing: .4px; }
  section { margin-bottom: 14px; }
  .muted { color: #5E5757; } .small { font-size: 9.5px; }
  .meta { text-align: right; color: #5E5757; line-height: 1.5; }
  .who { font-size: 13px; line-height: 1.5; margin-bottom: 10px; }
  .stats { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 8px; }
  .stat { flex: 1 1 22%; border: 1px solid #E4DEDC; border-radius: 8px; padding: 6px 8px; page-break-inside: avoid; }
  .sl { font-size: 9px; text-transform: uppercase; color: #5E5757; letter-spacing: .3px; }
  .sv { font-size: 17px; font-weight: 800; }
  .ss { font-size: 9px; color: #5E5757; }
  .cat { display: inline-block; margin: 0 12px 4px 0; }
  i { display: inline-block; width: 9px; height: 9px; border-radius: 5px; margin-right: 4px; vertical-align: -1px; }
  i.dash { width: 14px; height: 0; border-top: 2px dashed #2E7D4F; border-radius: 0; vertical-align: 3px; }
  .legend { display: flex; gap: 14px; color: #5E5757; margin-top: 2px; }
  table { width: 100%; border-collapse: collapse; }
  thead { display: table-header-group; }
  tr { page-break-inside: avoid; }
  th { text-align: left; font-size: 9.5px; text-transform: uppercase; color: #5E5757; border-bottom: 1.5px solid #E4DEDC; padding: 4px; }
  td { border-bottom: 1px solid #F0EBE9; padding: 4px; vertical-align: top; }
  .r { text-align: right; } .b { font-weight: 800; white-space: nowrap; }
  .alert { background: #FCEBEA; border-left: 4px solid #B3261E; padding: 6px 8px; margin-bottom: 10px; color: #7A1B15; }
  ul { margin: 2px 0 0 16px; padding: 0; }
  footer { margin-top: 12px; border-top: 1px solid #E4DEDC; padding-top: 6px; color: #5E5757; font-size: 9px; }
</style></head><body>
<header>
  <div><h1>Relatório de pressão arterial</h1><div class="muted">Medições feitas em casa pelo paciente</div></div>
  <div class="meta">Período: ${fmtDate(s.from)} a ${fmtDate(s.to)}<br/>${s.daysMeasured} dias com medição</div>
</header>
<div class="who"><b>Paciente:</b> ${e(input.patientName)}<br/><b>Para:</b> ${e(clinic.doctorName)} · ${e(clinic.specialty)} · ${e(registryLine)}${
    targetText ? `<br/><b>Meta definida pelo médico:</b> ${targetText}` : ''
  }</div>
${s.urgentCount ? `<div class="alert"><b>${s.urgentCount} medição${s.urgentCount > 1 ? 'ões' : ''} de 180/110 mmHg ou mais</b> no período.</div>` : ''}
${s.count === 0 ? '<p class="muted">Nenhuma medição no período.</p>' : `<section><div class="stats">${stats.join('')}</div><div>${cats}</div></section>`}
${chartBlock}
${medsBlock}
${weight}
${s.count ? `<section><h2>Todas as medições</h2><table><thead><tr><th>Data</th><th>Pressão</th><th>FC</th><th>Classificação</th><th>Observação</th></tr></thead><tbody>${rows}</tbody></table></section>` : ''}
<footer>Gerado pelo app Ritmo em ${fmtDate(s.to)}. Valores digitados pelo paciente a partir do aparelho de pressão. Classificação pela Diretriz Brasileira de Hipertensão (2020), apenas para orientação: a avaliação é do médico.</footer>
</body></html>`;
}

function formatDelta(kg: number) {
  const v = Math.round(kg * 10) / 10;
  return `${v > 0 ? '+' : ''}${v.toLocaleString('pt-BR')} kg`;
}
