# Play Console: respostas para "Segurança dos dados" e "Conteúdo do app"

Respostas conferidas com o código do app em 2026-12-19. Se o app passar a coletar outro dado, atualize esta lista e a política de privacidade (`src/lib/legal.ts`, depois `npx -y tsx scripts/privacy-page.ts`).

## Links

- **Política de privacidade:** https://thuliocribe.github.io/crowd/privacidade/
- **Exclusão de conta (link pedido pelo Google):** o mesmo link. A seção "Contato" explica como apagar a conta dentro do app (Privacidade e dados) ou pedir ao consultório.

## Segurança dos dados

### Visão geral
| Pergunta | Resposta |
|---|---|
| O app coleta ou compartilha algum dos tipos de dados exigidos? | **Sim** |
| Todos os dados coletados são criptografados em trânsito? | **Sim** (HTTPS) |
| Você oferece uma forma de os usuários pedirem a exclusão dos dados? | **Sim**: dentro do app (Privacidade e dados → Apagar conta) e pelo consultório |

### Tipos de dados coletados
Para **todos** os itens abaixo: **Coletado = Sim**, **Compartilhado = Não**. Hospedagem (Supabase), o Google Agenda do consultório e os serviços de aviso (Expo e Firebase) trabalham em nome do app e, pela regra do Google, isso não conta como compartilhamento. Nenhum dado é **processado de forma temporária** só no aparelho.

| Categoria (Play Console) | Tipo | Obrigatório ou opcional | Finalidade |
|---|---|---|---|
| Informações pessoais | Nome | Obrigatório | Funcionalidade do app; Gerenciamento da conta |
| Informações pessoais | Endereço de e-mail | Obrigatório | Funcionalidade do app; Gerenciamento da conta |
| Informações pessoais | Número de telefone | Opcional | Funcionalidade do app (o consultório falar com o paciente) |
| Informações pessoais | Endereço | Opcional | Funcionalidade do app |
| Saúde e condicionamento físico | Informações de saúde (pressão, batimentos, glicemia, peso, sintomas, remédios) | Opcional | Funcionalidade do app |
| Saúde e condicionamento físico | Informações de condicionamento físico (atividade física, sono) | Opcional | Funcionalidade do app |
| Mensagens | Outras mensagens no app (pedidos ao consultório) | Opcional | Funcionalidade do app |
| Arquivos e documentos | Arquivos e documentos (documentos que o consultório envia ao paciente) | Opcional | Funcionalidade do app |
| Agenda | Eventos da agenda (consultas e exames) | Opcional | Funcionalidade do app |
| Informações e desempenho do app | Registros de falhas | Opcional | Funcionalidade do app |
| IDs do dispositivo ou outros | IDs do dispositivo ou outros (identificador para receber avisos) | Opcional | Funcionalidade do app |

**Não coletados:** localização, fotos e vídeos, áudio, contatos, histórico de navegação, informações financeiras, anúncios ou identificador de publicidade.

## Conteúdo do app (outros formulários)

| Formulário | Resposta |
|---|---|
| Acesso ao app | **Todo ou parte do app tem acesso restrito.** Informe uma conta de teste de **paciente** (crie uma só para o revisor, com dados fictícios). Não informe a conta de médico. |
| Anúncios | **Não**, o app não tem anúncios |
| Classificação do conteúdo | Categoria **Utilitário, produtividade, comunicação ou outro**. Responda "não" a violência, sexo, linguagem, drogas, jogos de azar. Interação entre usuários: **não** (o paciente só fala com o consultório). |
| Público-alvo | **18 anos ou mais** |
| Apps de notícias | Não |
| Apps de saúde | Marque **Gerenciamento de medicamentos e tratamentos** e **Monitoramento de doenças e condições** (ou os nomes mais próximos). O app **não** é dispositivo médico regulado e **não** faz diagnóstico. |
| Apps governamentais | Não |
| Recursos financeiros | Nenhum |
| Permissões | O app pede só **notificações**. |

## Ficha da loja

- **Título, descrição curta e completa:** `marketing/2026-12-18-lancamento.md`, Peça 8.
- **Ícone 512 × 512:** `marketing/play-store/icone-512.png`
- **Imagem de destaque 1024 × 500:** `marketing/play-store/destaque-1024x500.png`
- **Capturas de tela:** de 2 a 8, tiradas do celular com uma conta de teste e dados fictícios (Início, Pressão, Remédios, Consultas, Outros registros). Não use dados de pacientes reais.
- **Categoria:** Medicina (ou Saúde e fitness). **E-mail de contato:** o do consultório.
