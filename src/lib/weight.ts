import type { HealthLog } from './supabase';

const DAY = 24 * 60 * 60 * 1000;
const dayMs = (iso: string) => new Date(`${iso}T12:00:00`).getTime();

export type WeightSummary = {
  kg: number;
  loggedOn: string;
  isToday: boolean;
  /** Change since the previous weighing, in kg (null when there is only one). */
  change: number | null;
  /** More than 1 kg in a day or 2 kg in 3 days: possible fluid retention (same rule as the diary). */
  rapidGain: boolean;
};

/** Latest weight from the diary, with the change and the rapid-gain warning. `today` is YYYY-MM-DD (local). */
export function weightSummary(logs: Pick<HealthLog, 'logged_on' | 'weight_kg'>[], today: string): WeightSummary | null {
  const weights = logs
    .filter((l) => l.weight_kg != null)
    .map((l) => ({ on: l.logged_on, kg: Number(l.weight_kg) }))
    .sort((a, b) => (a.on < b.on ? 1 : -1));
  const last = weights[0];
  if (!last) return null;
  const prev = weights.slice(1);
  const dayBefore = prev.find((w) => dayMs(last.on) - dayMs(w.on) === DAY);
  const recent = prev.filter((w) => dayMs(last.on) - dayMs(w.on) <= 3 * DAY);
  const minRecent = recent.length ? Math.min(...recent.map((w) => w.kg)) : null;
  const rapidGain =
    dayMs(today) - dayMs(last.on) <= 3 * DAY &&
    ((dayBefore != null && last.kg - dayBefore.kg >= 1) || (minRecent != null && last.kg - minRecent >= 2));
  return {
    kg: last.kg,
    loggedOn: last.on,
    isToday: last.on === today,
    change: prev[0] ? Math.round((last.kg - prev[0].kg) * 10) / 10 : null,
    rapidGain,
  };
}

/** 78.5 -> "78,5" */
export const formatKg = (kg: number) => kg.toFixed(1).replace('.', ',');
