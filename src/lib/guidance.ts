// General patient guidance shown on "Orientações". This is a starting text
// written from widely published cardiology patient-education material.
// IT MUST BE REVIEWED AND APPROVED BY THE DOCTOR BEFORE RELEASE: edit freely.
export type GuidanceTopic = { id: string; title: string; summary: string; items: string[] };

export const GUIDANCE_REVIEWED = false; // set to true after the doctor approves the text

export const GUIDANCE: GuidanceTopic[] = [
  {
    id: 'sal',
    title: 'Alimentação com pouco sal',
    summary: 'Menos sal ajuda a controlar a pressão e o inchaço.',
    items: [
      'Cozinhe com pouco sal e tire o saleiro da mesa.',
      'Tempere com alho, cebola, limão, ervas e especiarias.',
      'Evite embutidos (presunto, salsicha, linguiça), enlatados, temperos prontos, salgadinhos e macarrão instantâneo.',
      'Leia o rótulo: prefira produtos com menos sódio.',
      'Dê preferência a frutas, verduras, legumes, grãos integrais e peixes.',
      'Se o médico limitou a quantidade de líquidos, siga essa orientação.',
    ],
  },
  {
    id: 'stent',
    title: 'Depois do stent ou da cirurgia',
    summary: 'Os primeiros meses pedem atenção aos remédios e à recuperação.',
    items: [
      'Nunca pare os antiagregantes (como AAS, clopidogrel ou ticagrelor) por conta própria: isso pode entupir o stent.',
      'Antes de qualquer procedimento, inclusive no dentista, avise que você tem stent e quais remédios toma.',
      'Observe o local da punção ou do corte. Procure o médico se houver vermelhidão, calor, pus, febre ou sangramento.',
      'Volte às atividades aos poucos, conforme o que o médico liberou.',
      'Leve todos os seus exames e a lista de remédios às consultas.',
    ],
  },
  {
    id: 'atividade',
    title: 'Atividade física',
    summary: 'Movimentar-se faz bem ao coração, com a liberação do médico.',
    items: [
      'Comece só depois que o médico liberar e siga o tipo e a intensidade indicados.',
      'Caminhadas leves e regulares costumam ser um bom começo.',
      'Você deve conseguir conversar enquanto se exercita.',
      'Pare e procure ajuda se sentir dor no peito, falta de ar forte, tontura ou palpitação.',
      'Evite exercícios intensos em dias muito quentes ou logo após as refeições.',
    ],
  },
  {
    id: 'remedios',
    title: 'Uso correto dos remédios',
    summary: 'Tomar certo, todos os dias, é parte do tratamento.',
    items: [
      'Tome nos horários combinados. Use os lembretes do app.',
      'Não mude a dose nem pare um remédio sem falar com o médico.',
      'Se esquecer uma dose, não tome duas juntas. Na dúvida, pergunte ao médico ou ao farmacêutico.',
      'Evite anti-inflamatórios (como ibuprofeno e diclofenaco) sem orientação médica.',
      'Leve a lista de remédios a todas as consultas e ao pronto-socorro.',
    ],
  },
  {
    id: 'habitos',
    title: 'Hábitos que protegem o coração',
    summary: 'Pequenas mudanças somam muito.',
    items: [
      'Não fume. Se precisar de ajuda para parar, fale com o médico.',
      'Evite bebidas alcoólicas ou consuma o mínimo, conforme orientação.',
      'Durma bem e procure controlar o estresse.',
      'Mantenha o peso, a glicose e o colesterol sob controle.',
      'Pese-se e meça a pressão regularmente, e anote no app.',
    ],
  },
  {
    id: 'urgencia',
    title: 'Quando procurar o pronto-socorro',
    summary: 'Nestes casos, não espere: ligue 192 (SAMU).',
    items: [
      'Dor, aperto ou queimação no peito, que pode ir para o braço, as costas, o pescoço ou a mandíbula.',
      'Falta de ar forte ou que piora em repouso ou deitado.',
      'Desmaio, ou tontura forte com suor frio.',
      'Fraqueza, dormência ou boca torta de um lado do corpo, ou dificuldade para falar.',
      'Palpitação forte e contínua com mal-estar.',
      'Pressão 180/110 ou mais, com sintomas.',
    ],
  },
];
