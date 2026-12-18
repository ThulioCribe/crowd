// Pure rules for push notifications, kept apart from the native modules so they can be tested.

/** True when a reading is in the range that warns the doctor (see push_on_high_pressure). */
export function isAlertPressure(systolic: unknown, diastolic: unknown): boolean {
  return Number(systolic) >= 180 || Number(diastolic) >= 110;
}

export type Href = '/agenda' | '/consultorio' | `/paciente/${string}` | { pathname: '/medico'; params: { aba: string } };

/**
 * Where a tapped notification leads, or null. Only known screens are opened,
 * and each role only opens its own: a patient never lands in the clinic area.
 */
export function notificationTarget(url: string, role: string): Href | null {
  if (role === 'patient') return url === '/agenda' || url === '/consultorio' ? url : null;
  if (role !== 'doctor' && role !== 'secretary') return null;
  if (url === '/medico?aba=pedidos') return { pathname: '/medico', params: { aba: 'pedidos' } };
  const m = /^\/paciente\/([0-9a-f-]{36})$/i.exec(url);
  if (m && role === 'doctor') return `/paciente/${m[1]}`;
  return null;
}
