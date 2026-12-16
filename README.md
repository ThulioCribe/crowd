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
2. O servidor já está pronto. É o projeto Supabase **ritmo**, na região de São Paulo, e o arquivo `.env` já aponta para ele. Esse arquivo guarda somente a chave pública, que é feita para ficar dentro do app. Para usar outro projeto, rode `supabase/migrations/20261216000000_init.sql` nele e troque os valores do `.env`.
3. Inicie o app:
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

## Recuperação de senha

O app recupera a senha por **código enviado por e-mail**. Ele não usa link, então funciona tanto no Expo Go quanto no app instalado. Para o código chegar, o modelo do e-mail no Supabase precisa mostrá-lo. Para configurar, siga estes passos:

1. No Supabase, abra **Authentication → Emails → Reset Password**.
2. Use o assunto: `Ritmo: seu código para criar uma nova senha`.
3. Use este corpo:

```html
<h2>Recuperar senha do Ritmo</h2>
<p>Use este código no aplicativo para criar uma nova senha:</p>
<p style="font-size:28px;font-weight:bold;letter-spacing:6px">{{ .Token }}</p>
<p>O código vale por pouco tempo. Se você não pediu a troca de senha, ignore este e-mail.</p>
```
