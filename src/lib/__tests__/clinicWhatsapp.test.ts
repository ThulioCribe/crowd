import { appointmentMessage, clinicWhatsappUrl } from '../clinicWhatsapp';

describe('appointmentMessage', () => {
  it('lists everything the patient filled in', () => {
    const m = appointmentMessage({ kind: 'exame', title: 'Ecocardiograma', date: '20/12/2026', time: '14:30', location: 'Hospital X', notes: 'Jejum', patientName: 'Maria' });
    expect(m).toContain('Sou Maria, paciente do');
    expect(m).toContain('agendar um exame');
    expect(m).toContain('• Exame: Ecocardiograma');
    expect(m).toContain('20/12/2026 às 14:30');
    expect(m).toContain('• Local: Hospital X');
    expect(m).toContain('• Observações: Jejum');
  });
  it('leaves out empty optional fields', () => {
    const m = appointmentMessage({ kind: 'consulta', title: 'Retorno', date: '01/02/2027', time: '09:00', location: ' ', notes: null });
    expect(m).toContain('agendar uma consulta');
    expect(m).not.toContain('Local');
    expect(m).not.toContain('Observações');
  });
});

describe('clinicWhatsappUrl', () => {
  it('adds the country code and encodes the text', () => {
    expect(clinicWhatsappUrl('Olá & até', '(31) 99999-8888')).toBe('https://wa.me/5531999998888?text=Ol%C3%A1%20%26%20at%C3%A9');
  });
  it('keeps a number that already has 55', () => {
    expect(clinicWhatsappUrl('x', '5531999998888')).toBe('https://wa.me/5531999998888?text=x');
  });
  it('is null without a number', () => {
    expect(clinicWhatsappUrl('x', '')).toBeNull();
  });
});
