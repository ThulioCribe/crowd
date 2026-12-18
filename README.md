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
- A marcação "tomei o remédio", para acompanhar a adesão ao tratamento.
- A publicação nas lojas com EAS (`npx eas-cli build`).

## Avisos do consultório no celular

O paciente recebe uma notificação quando:

- o consultório publica um **recado**, que vai para todos os pacientes;
- um **pedido** dele muda de situação ou recebe resposta;
- chega um **documento** novo, como receita, pedido de exame ou atestado;
- o médico muda o **plano de cuidado**.

Ao tocar na notificação, o app abre em "Meu consultório". Por privacidade, o texto é genérico ("Novo documento do consultório") e nunca mostra nada clínico na tela de bloqueio.

**O consultório também recebe avisos:**
- **Médico:** quando um paciente que compartilha os dados anota uma pressão de **180/110 ou mais**, ou marca **dor no peito** ou **desmaio** no diário. Para não tocar várias vezes, o mesmo alerta do mesmo paciente só se repete depois de 6 horas no caso da pressão, e de 12 horas no caso dos sintomas. Medições antigas, enviadas depois pela fila sem internet, não geram alerta. O toque abre a ficha do paciente.
- **Médico e secretária:** quando um paciente envia um **pedido** novo. O toque abre a aba Pedidos.
- O celular do consultório só se registra depois da verificação em duas etapas. No Android, esses avisos usam o canal "Alertas dos pacientes".

**Como funciona:**
- No banco, gatilhos escrevem cada aviso na tabela `push_outbox`. O texto é decidido ali, e não pelo app.
- Depois de cada ação, o app do consultório chama a função `supabase/functions/send-push`, que envia a fila pelo serviço de notificações do Expo.
- Avisos que não saírem são tentados de novo na próxima chamada. Depois de 1 dia, eles são descartados.
- O celular do paciente se registra ao entrar no app (tabela `push_tokens`) e se descadastra ao sair da conta.

**Para funcionar, faça uma vez só:**
1. ✅ O projeto já está ligado ao EAS como `@cribe/ritmo`, com o `projectId` no `app.json`.
   - O `google-services.json` do Firebase (projeto `ritmo-ba0a5`) **não fica no GitHub**, porque o repositório é público. O `app.config.js` aponta para ele.
   - Nas builds, o arquivo vem da variável de arquivo `GOOGLE_SERVICES_JSON` do EAS. Para rodar localmente, coloque o arquivo na raiz do projeto.
2. Configure as credenciais de envio:
   - **Android:** a chave do Firebase (FCM V1). Veja https://docs.expo.dev/push-notifications/fcm-credentials/
   - **iPhone:** a chave APNs, que o `eas build` oferece criar no primeiro build e exige uma conta paga de desenvolvedor da Apple.
3. Teste numa **build de desenvolvimento ou de preview**. No Android, o Expo Go não recebe notificações enviadas pelo servidor desde o SDK 53. Os lembretes locais, como os de remédio e de consulta, continuam funcionando no Expo Go.

Para ver o que foi enviado, abra Supabase > Table Editor > `push_outbox`. A coluna `result` mostra para quantos celulares cada aviso saiu.

## Outros registros

Na tela inicial, o cartão **Outros registros** mostra o último valor de **glicemia**, **frequência cardíaca**, **sono** e **atividade física**. O botão "Continuar registros" abre a tela `/registros`, onde o paciente anota cada um e vê o histórico.

- Na glicemia, o paciente marca quando mediu: em jejum, antes de comer, 2 horas depois de comer ou em outro horário. Na atividade, marca o tipo, como caminhada ou bicicleta.
- Os avisos usam valores de referência gerais e **precisam ser revisados pelo médico** (`src/lib/measures.ts`):
  - glicemia abaixo de 70, ou de 300 ou mais: aviso urgente, com a orientação de ligar 192 se o paciente passar mal;
  - glicemia de 100 ou mais em jejum, ou de 200 ou mais em qualquer horário: aviso;
  - batimentos acima de 120 ou abaixo de 40 em repouso: aviso.
- Os dados ficam na tabela `health_measures`. O médico vê os últimos 30 dias na ficha do paciente, se o paciente compartilha os dados. Os registros também entram no "Baixar meus dados".

## Relatório da pressão em PDF

Na aba Pressão, em "Histórico", o paciente toca em **Relatório em PDF** e escolhe 30 ou 90 dias. O app monta um PDF A4 e abre o compartilhamento do celular, com WhatsApp, e-mail, Arquivos e Imprimir. O PDF traz:

- o paciente, o médico com CRM e RQE, e a meta do plano de cuidado, se houver;
- um aviso se houve alguma medição de 180/110 ou mais;
- as médias do período, da manhã e da noite, os batimentos, a maior e a menor medição, quanto ficou dentro da meta e a classificação de cada medição;
- o gráfico da evolução, com a linha da meta;
- os remédios em uso, com as doses tomadas;
- o peso e os sintomas anotados no diário;
- a tabela com todas as medições.

O PDF é criado no próprio celular, sem passar por nenhum servidor. Sem internet, ele sai só com as medições. O código fica em `src/lib/report.ts`, que faz as contas e monta a página, e em `src/lib/reportPdf.ts`, que busca os dados e compartilha.

### Para onde vai o relatório

Ao tocar em **Relatório em PDF**, abre um painel com o período (30 ou 90 dias) e as opções:

- **Enviar ao consultório (WhatsApp)**: só no Android; veja abaixo.
- **Enviar ao consultório (e-mail)**: abre o app de e-mail do celular com o endereço em `src/lib/clinic.ts` (`email`), o assunto, a mensagem e o PDF anexado. Funciona no Android e no iPhone.
- **Baixar no celular**: no Android, abre o "Salvar como" do próprio sistema, com o nome do arquivo preenchido, e o paciente escolhe a pasta, normalmente Downloads. No iPhone, abre o compartilhamento, que tem "Salvar em Arquivos".
- **Compartilhar (e-mail, outros apps)**: abre o compartilhamento normal.

### Enviar direto ao consultório (Android)

Em **Enviar ao consultório**, o WhatsApp abre já na conversa do número em `src/lib/clinic.ts`, com o PDF anexado e uma mensagem com o nome do paciente. O paciente só toca em enviar. O arquivo chega com um nome como `Relatorio-pressao-Maria-Silva-2026-12-18.pdf`.

- O envio ao WhatsApp e o "Salvar como" ficam no módulo nativo local `modules/clinic-share` (Kotlin). Ele só funciona numa build nova (EAS), e não no Expo Go.
- Abrir direto na conversa usa um recurso do WhatsApp que não é oficial. Se uma versão do WhatsApp o ignorar, o WhatsApp abre com o PDF e pede para escolher a conversa.
- Sem WhatsApp instalado, o app abre o compartilhamento normal.
- No iPhone, a Apple não deixa um app abrir uma conversa específica com um arquivo. Lá o app mostra o compartilhamento, e o paciente escolhe WhatsApp e o consultório.

## LGPD

Os dados de saúde são dados sensíveis. Antes de lançar o app, ele precisa de:

- uma política de privacidade;
- um termo de consentimento aceito pelo paciente no cadastro;
- um projeto Supabase hospedado em região adequada, como São Paulo (`sa-east-1`).

## Recuperação de senha

O app recupera a senha por **código enviado por e-mail**. Ele não usa link, então funciona tanto no Expo Go quanto no app instalado. Para o código chegar, o modelo do e-mail no Supabase precisa mostrá-lo (`{{ .Token }}`). Sem isso, ninguém consegue criar uma senha nova. Para configurar, uma vez só:

1. No Supabase, abra **Authentication → Emails → Reset Password**.
2. Em **Subject**, use: `Seu código para criar uma nova senha no Ritmo`.
3. Em **Body**, apague o que estiver lá e cole o conteúdo de `supabase/templates/recuperar-senha.html`. Salve.

Para testar, toque em "Esqueci a senha" no app com uma conta de teste e veja se o e-mail chega com o código de números.

## Consultas marcadas pelo consultório (Google Agenda)

O consultório marca a consulta no Google Agenda e coloca o **e-mail do paciente**, o mesmo que ele usa no app, como **convidado**. Quando o paciente abre a aba Consultas, o app traz essa consulta sozinho. Ela aparece com a etiqueta "Marcado pelo consultório" e já ativa os lembretes. Se o consultório remarcar ou cancelar no Google Agenda, o app atualiza na próxima vez que o paciente abrir a aba.

- **Consulta online:** se o evento tiver Google Meet, o app mostra o botão "Entrar na consulta".
- **Confirmação de presença:** o paciente responde "Vou comparecer" ou "Não vou poder ir" no app. Um dia antes, o lembrete pede essa confirmação. O médico e a secretária veem as respostas na aba **Agenda** da área do consultório. Se a consulta for remarcada, a confirmação é pedida de novo.
- Importante: crie as consultas sempre na agenda ligada ao app (hoje, "agendaconsultorio"), não na agenda principal.

Quem faz isso é a função `supabase/functions/sync-clinic-calendar`, que já está publicada no Supabase. Para ela funcionar, a configuração precisa ser feita uma única vez:

1. **Google Cloud** (console.cloud.google.com), com a conta do consultório:
   - Crie um projeto, por exemplo "Ritmo".
   - Em "APIs e serviços", ative a **Google Calendar API**.
   - Em "IAM e administrador", vá a "Contas de serviço", crie uma conta de serviço e, em "Chaves", gere uma chave do tipo **JSON**. Guarde esse arquivo com cuidado, porque ele é uma senha.
2. **Google Agenda do consultório**:
   - Abra as configurações da agenda e vá a "Compartilhar com pessoas específicas".
   - Adicione o e-mail da conta de serviço, que termina em `iam.gserviceaccount.com`, com a permissão **"Ver todos os detalhes do evento"**.
   - Em "Integrar agenda", copie o **ID da agenda**.
3. **Supabase**: entre em Edge Functions, depois Secrets, e crie dois segredos:
   - `GOOGLE_SERVICE_ACCOUNT_JSON`: cole todo o conteúdo do arquivo JSON.
   - `GOOGLE_CALENDAR_ID`: cole o ID da agenda.

### Marcar pelo app

Na área do consultório, a aba **Agenda** tem o botão **Marcar consulta**. Ele mostra, dia a dia, o que já está na agenda do Google e os horários livres. Depois de escolher o paciente, o horário, o tipo e a duração, a consulta é criada no Google Agenda e aparece na hora no app do paciente, que recebe um aviso para confirmar. Quem faz isso é a função `supabase/functions/clinic-calendar`.

- Para marcar, a conta de serviço precisa da permissão **"Fazer alterações nos eventos"** na agenda. Só para ler, basta "Ver todos os detalhes do evento".
- O Google não deixa uma conta de serviço convidar pessoas numa conta pessoal. Por isso, o evento leva o código do paciente no app (propriedade privada `ritmoPatientId`), e a sincronização reconhece esse código além do e-mail do convidado.
- **Remarcar e desmarcar:** cada consulta da aba Agenda tem os botões **Remarcar**, que abre os horários livres e mantém a duração, e **Desmarcar**. A mudança vai para o Google Agenda e para o app do paciente, que recebe um aviso. Remarcar pede a confirmação de presença de novo. Mexer direto no Google Agenda também funciona: o app do paciente atualiza na próxima vez que ele abrir a aba Consultas.

Algumas dicas de uso:
- Use um evento por paciente.
- Se o título tiver o nome de um exame, como "Ecocardiograma", ele aparece no app como exame.
- O local e a descrição do evento aparecem para o paciente.

## Área do médico

Quando o médico entra no app, ele vê a **Área do médico** no lugar das telas do paciente. Lá tem:

- **Lista de pacientes:** os casos urgentes aparecem primeiro. Os alertas são automáticos:
  - pressão de 180/110 ou mais nos últimos 3 dias;
  - média de 7 dias acima de 140/90;
  - dor no peito ou desmaio anotados no diário;
  - ganho de peso de 2 kg em 3 dias;
  - adesão aos remédios abaixo de 80%;
  - mais de 7 dias sem medir.
- **Ficha do paciente:**
  - contato, com botões de ligar e WhatsApp, e endereço;
  - gráfico e últimas medições;
  - remédios, com a adesão de cada um;
  - diário de 30 dias;
  - próximas consultas.

O acesso é **somente leitura**. Ele só mostra os pacientes que tocaram em "Permitir" no cartão da tela inicial. O paciente pode desligar o compartilhamento quando quiser, em Privacidade e dados, e o banco de dados garante essas regras.

**Para ativar o acesso do médico**, faça uma vez só:
1. O médico cria a conta normalmente no app, em "Primeiro acesso".
2. No Supabase, abra o SQL Editor e rode o comando abaixo, trocando pelo e-mail dele:
   ```sql
   update public.profiles set role = 'doctor' where email = 'EMAIL_DO_MEDICO';
   ```
3. Ele sai do app e entra de novo.

Nenhum usuário consegue se dar o perfil de médico sozinho. Só quem tem acesso ao painel do Supabase consegue fazer isso.

## Recursos exclusivos do consultório

- **Recados:** o médico ou a secretária publicam, na Área do consultório, em "Recados", avisos que aparecem para todos os pacientes, como férias ou mudança de horário. Dá para escolher até quando cada recado fica no ar.
- **Plano de cuidado:** na ficha do paciente, o médico define a meta de pressão, a meta de peso, com que frequência medir e orientações próprias para aquele paciente. O paciente vê o plano em "Meu consultório", e a tela inicial mostra se a última pressão está dentro da meta.
- **Receitas e pedidos de exame:** na ficha do paciente, o médico envia o PDF ou a foto da receita, do pedido de exame ou do atestado. O paciente abre o arquivo em "Meu consultório" por um link privado que expira em 5 minutos. O app guarda uma **cópia**: a receita continua sendo emitida e assinada no sistema de prescrição do médico.
- **Pedidos ao consultório:** o paciente pede retorno, renovação de receita ou pedido de exame. Os pedidos chegam na aba "Pedidos" da Área do consultório, com botões de ligar e de WhatsApp. O consultório responde e marca o pedido como em andamento ou concluído, e o paciente vê o andamento.

**Secretária:** ela vê apenas os pedidos e os recados, nunca os dados clínicos. Para ativar o acesso, ela cria uma conta no app, e depois você roda no SQL Editor do Supabase:
```sql
update public.profiles set role = 'secretary' where email = 'EMAIL_DA_SECRETARIA';
```

## Segurança e LGPD

- **Dados no celular criptografados:** a sessão, as cópias das telas e a fila sem internet são cifradas com AES-256. A chave fica no cofre seguro do celular, que é o Keychain no iPhone e o Keystore no Android.
- **Termos de uso e política de privacidade:** o texto fica em `src/lib/legal.ts`. **Hoje ele é um rascunho, e o advogado precisa revisá-lo e substituí-lo antes do lançamento.** O aceite fica registrado na tabela `consents`, com a versão e a data. Quando o texto mudar, troque `TERMS_VERSION`, e todos os usuários vão aceitar a versão nova ao abrir o app.
- **Verificação em duas etapas** para o médico e a secretária: no primeiro acesso, eles configuram um aplicativo autenticador, e depois digitam o código a cada login. O próprio banco de dados só libera os dados clínicos, os pedidos e os recados para sessões verificadas dessa forma. Se alguém perder o celular com o autenticador, apague o fator em Supabase > Authentication > Users, no usuário, em MFA factors. No próximo login, ele configura de novo.
- **Registro de acessos:** cada vez que o consultório abre uma ficha, vê a lista, abre ou envia um documento ou edita o plano, isso fica registrado na tabela `access_logs`. O paciente vê esses acessos em Privacidade e dados.

## Qualidade e publicação

- **Lint:** rode `npm run lint`, que usa a configuração oficial do Expo (`eslint.config.js`). Hoje ele passa sem erros, mas mostra 35 avisos das regras novas do React (`purity`, `refs`, `set-state-in-effect`). São padrões antigos do app, para corrigir tela por tela e testar no celular.
- **Testes automáticos:** rode `npm test`. Eles cobrem a classificação da pressão, os alertas do médico, a adesão aos remédios, a busca de remédios e a codificação usada na criptografia.
- **Erros no celular:** quando o app trava ou dá erro, isso é registrado na tabela `app_errors`, que você vê em Supabase > Table Editor. O paciente vê uma tela "Algo deu errado", com o botão "Tentar de novo".
- **Lembretes:** são reprogramados sempre que o app abre ou volta para a tela, no máximo a cada 30 minutos.
- **Google Agenda:** a função lê a agenda do Google no máximo a cada 5 minutos e reaproveita essa leitura para todos os pacientes.
- **Build e lojas:** o `eas.json` já está pronto, com os perfis development, preview e production, e o projeto já está ligado ao EAS (`@cribe/ritmo`), então não precisa rodar `eas init` de novo. No computador, com o projeto aberto:
  ```bash
  npx eas-cli@latest login
  npx eas-cli@latest build --profile preview --platform android      # APK para testar no celular
  npx eas-cli@latest build --profile production --platform android   # versão para a Google Play
  ```
  Para os avisos no Android, o EAS precisa da variável de arquivo `GOOGLE_SERVICES_JSON` e da chave FCM V1 (veja "Avisos do consultório no celular"). O app usa bibliotecas nativas novas, como o cofre seguro e o calendário. Por isso, o teste completo deve ser feito numa build de preview, não no Expo Go.
