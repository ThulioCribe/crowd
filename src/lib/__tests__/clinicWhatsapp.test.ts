import { clinicWhatsappUrl, consultRequestMessage } from '../clinicWhatsapp';

describe('consultRequestMessage', () => {
  it('names the patient, the request and the notes', () => {
    const m = consultRequestMessage({ title: 'Retorno', period: 'Manhã', notes: 'Prefiro de manhã', patientName: 'Maria' });
    expect(m).toContain('• Período que prefiro: manhã');
    expect(m).toContain('Sou Maria, paciente do');
    expect(m).toContain('agendar uma consulta');
    expect(m).toContain('• Retorno');
    expect(m).toContain('• Observações: Prefiro de manhã');
  });
  it('has no date, time or exam, and leaves out empty notes', () => {
    const m = consultRequestMessage({ title: 'Consulta com Dr. Thiago', notes: ' ' });
    expect(m).not.toMatch(/Data|horário|exame|Observações|Período/i);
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
