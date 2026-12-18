import { clinicWhatsappNumber, clinicWhatsappUrl, consultRequestMessage, reportFileName, reportMessage } from '../clinicWhatsapp';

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

describe('report to the clinic', () => {
  it('normalizes the clinic number', () => {
    expect(clinicWhatsappNumber('5571999001809')).toBe('5571999001809');
    expect(clinicWhatsappNumber('(71) 99900-1809')).toBe('5571999001809');
    expect(clinicWhatsappNumber('')).toBeNull();
  });

  it('writes the message that goes with the PDF', () => {
    const text = reportMessage('Maria Silva', 30);
    expect(text).toContain('Sou Maria Silva, paciente do Dr. Thiago Coelho Ribeiro.');
    expect(text).toContain('últimos 30 dias');
    expect(reportMessage(null, 90)).toContain('Sou paciente do');
  });

  it('builds a safe file name', () => {
    expect(reportFileName('José da Conceição', '2026-12-18')).toBe('Relatorio-pressao-Jose-da-Conceicao-2026-12-18.pdf');
    expect(reportFileName('  ', '2026-12-18')).toBe('Relatorio-pressao-2026-12-18.pdf');
    expect(reportFileName('a/b\\c', '2026-12-18')).toBe('Relatorio-pressao-a-b-c-2026-12-18.pdf');
  });
});
