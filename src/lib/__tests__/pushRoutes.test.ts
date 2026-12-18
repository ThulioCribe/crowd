import { isAlertPressure, notificationTarget } from '../pushRoutes';

const ID = '3f1c2a9e-8b7d-4c6e-9a1b-2c3d4e5f6a7b';

describe('isAlertPressure', () => {
  it('matches the database trigger: 180 or more, or 110 or more', () => {
    expect(isAlertPressure(180, 90)).toBe(true);
    expect(isAlertPressure(150, 110)).toBe(true);
    expect(isAlertPressure('181', '70')).toBe(true);
    expect(isAlertPressure(179, 109)).toBe(false);
    expect(isAlertPressure(undefined, undefined)).toBe(false);
  });
});

describe('notificationTarget', () => {
  it('opens the patient screens for a patient', () => {
    expect(notificationTarget('/agenda', 'patient')).toBe('/agenda');
    expect(notificationTarget('/consultorio', 'patient')).toBe('/consultorio');
  });

  it('never sends a patient into the clinic area', () => {
    expect(notificationTarget(`/paciente/${ID}`, 'patient')).toBeNull();
    expect(notificationTarget('/medico?aba=pedidos', 'patient')).toBeNull();
  });

  it('opens the patient record for the doctor only', () => {
    expect(notificationTarget(`/paciente/${ID}`, 'doctor')).toBe(`/paciente/${ID}`);
    expect(notificationTarget(`/paciente/${ID}`, 'secretary')).toBeNull();
  });

  it('opens the Pedidos tab for the clinic team', () => {
    const target = { pathname: '/medico', params: { aba: 'pedidos' } };
    expect(notificationTarget('/medico?aba=pedidos', 'doctor')).toEqual(target);
    expect(notificationTarget('/medico?aba=pedidos', 'secretary')).toEqual(target);
  });

  it('ignores unknown or malformed links', () => {
    expect(notificationTarget('/paciente/../privacidade', 'doctor')).toBeNull();
    expect(notificationTarget('https://example.com', 'doctor')).toBeNull();
    expect(notificationTarget('/consultorio', 'doctor')).toBeNull();
  });
});
