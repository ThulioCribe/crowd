# Ritmo

Aplicativo para os pacientes de um consultório de cardiologia, para Android e iPhone. É feito com React Native e Expo, e usa o Supabase como servidor.

## O que a primeira versão faz

- **Login do paciente.** O paciente cria a conta com nome, e-mail e senha, e cada um vê somente os próprios dados.
- **Registro de pressão.** O paciente anota a máxima, a mínima e os batimentos, e vê o histórico com a classificação da Diretriz Brasileira de Hipertensão (2020). Se a pressão chegar a 180/110 ou mais, o app mostra um alerta orientando a procurar atendimento.
- **Lembrete de remédio.** O paciente cadastra o remédio, a dose e os horários, e recebe uma notificação todos os dias nesses horários.

O app não substitui a consulta médica, e isso aparece na tela inicial.

## Como rodar

1. Instale as dependências:
   ```bash
   npm install
   ```
2. Crie um projeto no [Supabase](https://supabase.com) e rode o SQL de `supabase/migrations/20261216000000_init.sql`, pelo SQL Editor ou com `supabase db push`.
3. Copie `.env.example` para `.env.local` e preencha com a URL e a chave pública (anon) do projeto.
4. Inicie o app:
   ```bash
   npx expo start
   ```
   Depois abra no celular com o app **Expo Go**, lendo o QR code. As notificações agendadas precisam de um aparelho de verdade, porque não funcionam no simulador.

## Estrutura

```
src/app/          telas (Expo Router): login, inicio, pressao, remedios
src/lib/          Supabase, sessão, classificação da pressão, lembretes
src/components/   botões, campos e cartões
supabase/         esquema do banco com RLS (cada paciente só acessa o que é dele)
```

## Próximos passos possíveis

- Uma área do médico para acompanhar a pressão dos pacientes, com convite e consentimento do paciente.
- Um gráfico da pressão por semana e por mês.
- A marcação "tomei o remédio", para acompanhar a adesão ao tratamento.
- A publicação nas lojas com EAS (`npx eas-cli build`).

## LGPD

Os dados de saúde são dados sensíveis. Antes de lançar o app, ele precisa de:

- uma política de privacidade;
- um termo de consentimento aceito pelo paciente no cadastro;
- um projeto Supabase hospedado em região adequada, como São Paulo (`sa-east-1`).
