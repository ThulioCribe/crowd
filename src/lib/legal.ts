// Terms of use and privacy policy shown in the app.
// DRAFT: must be reviewed and replaced by the lawyer's text before release.
// Bump TERMS_VERSION whenever the text changes: everyone is asked to accept again.
import { clinic } from './clinic';

export const TERMS_VERSION = '2026-12-16-rascunho';
export const TERMS_DOCUMENT = 'termos_e_privacidade';

export const TERMS_SECTIONS: { title: string; body: string }[] = [
  {
    title: 'Para que serve o Ritmo',
    body: `O Ritmo é o aplicativo de acompanhamento dos pacientes do consultório de ${clinic.doctorName} (${clinic.crm}). Ele ajuda você a registrar a pressão, o peso, os sintomas e os remédios, e a receber lembretes. O app não faz diagnóstico, não substitui a consulta e não deve ser usado em emergências: nesses casos, ligue 192 (SAMU).`,
  },
  {
    title: 'Quais dados coletamos',
    body: 'Nome, e-mail, telefone e endereço que você informar; medições de pressão e batimentos; peso e sintomas do diário; remédios, horários e doses tomadas; consultas e exames; pedidos que você envia ao consultório. São dados pessoais sensíveis de saúde, tratados conforme a Lei Geral de Proteção de Dados (Lei 13.709/2018).',
  },
  {
    title: 'Para que usamos',
    body: `Somente para o seu acompanhamento de saúde com ${clinic.doctorName}: mostrar seus registros, enviar lembretes e, se você permitir, deixar o médico acompanhar sua evolução entre as consultas. Não vendemos, não usamos para publicidade e não compartilhamos com terceiros, exceto os serviços técnicos necessários para o app funcionar (hospedagem do banco de dados no Brasil).`,
  },
  {
    title: 'Quem vê seus dados',
    body: 'Você. O médico só vê seus dados de saúde se você ativar o compartilhamento, e pode só ver, nunca alterar. A secretária vê apenas os pedidos que você envia ao consultório. Cada acesso do consultório à sua ficha fica registrado, e você pode consultar esse registro em Privacidade e dados.',
  },
  {
    title: 'Como protegemos',
    body: 'Os dados ficam em servidor no Brasil, com acesso restrito por regras no banco de dados. No celular, o que o app guarda fica criptografado. O acesso do consultório exige verificação em duas etapas.',
  },
  {
    title: 'Seus direitos',
    body: 'Você pode, a qualquer momento: ver e corrigir seus dados; baixar uma cópia de tudo; desligar o compartilhamento com o médico; e apagar sua conta e todos os dados. Tudo isso está em Privacidade e dados. Dúvidas sobre seus dados podem ser enviadas ao consultório.',
  },
  {
    title: 'Responsabilidades',
    body: 'As medições e informações são registradas por você e podem conter erros. Os alertas do app são automáticos e apenas orientativos. Siga sempre a orientação do seu médico e não altere remédios por conta própria.',
  },
];
