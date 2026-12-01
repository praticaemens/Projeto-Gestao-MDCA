# Contrato: Projeto e Ciclo

> Fronteira de dados entre o módulo `pessoas/` e o módulo `financeiro/`. **Status: rascunho do lado de pessoas, pendente de validação com o time de financeiro.** Qualquer mudança neste documento depois de validado exige acordo registrado dos dois times — não é um arquivo que um lado edita sozinho.

## Por que este documento existe

Os dois módulos são independentes (schema próprio, backend próprio, time próprio), mas compartilham a mesma instância de Postgres e um conceito de domínio comum: **Projeto** (permanente) e **Ciclo** (sua edição anual — RN03/RN04 do módulo pessoas). O financeiro precisa amarrar orçamento, prestação de contas e editais a um projeto/ciclo real; pessoas precisa que ninguém altere ou duplique esse conceito por fora. Este documento é o contrato que resolve essa tensão sem forçar os dois módulos a virar um só.

## Regra de propriedade

- **`pessoas` é dono de `Projeto` e `Ciclo`** — schema, migrations, regras de ciclo de vida (nunca excluído, renovação cria Ciclo novo no mesmo Projeto, etc.).
- **`financeiro` nunca escreve em `pessoas.projeto` nem `pessoas.ciclo`.** Leitura é permitida via referência entre schemas (mesma instância Postgres — ver `../docker-compose.yml` na raiz), nunca escrita.
- Mudar um campo desta superfície (remover, renomear, mudar tipo) é mudança de contrato: atualizar este documento **e** registrar o acordo na seção "Histórico de mudanças" antes de a migration entrar em produção.

## Schema único — desde 2026-11-10 (validação pendente pelo time de pessoas)

Os dois módulos passaram a viver no schema `public`, com o formato do `public` montado no Supabase. As migrations que fazem a mudança são a `0008_public` de pessoas e a `0002_public` do financeiro, nessa ordem. Elas **movem** as tabelas (`ALTER TABLE ... SET SCHEMA`), com dados, GRANTs e gatilhos, e removem os schemas `pessoas` e `financeiro`.

O que mudou na fronteira:

- **Dono por tabela, não por schema.** Cada backend tem a lista das próprias tabelas em `app/core/db.py::TABELAS_DO_MODULO`, e o Alembic de cada um só toca o que está nela.
  - **Pessoas:** `eixo_atuacao`, `organizacao`, `organizacao_eixo`, `papel`, `usuario`, `usuario_papel`, `log_auditoria`, `limite_login`, `projeto`, `ciclo`, `dia_atividade`, `projeto_membro`.
  - **Financeiro:** `categoria`, `conta_financeira`, `lancamento`, `comprovante`, `orcamento`, `item`.
- **FKs reais entre os módulos.** `conta_financeira`, `lancamento`, `orcamento` e `item` apontam para `projeto`, `ciclo` e `usuario`. Consequência para pessoas: projeto, ciclo e usuário com dado financeiro não podem ser apagados — o que já era regra (RN01, RN13).
- **Papéis numa lista só** (`papel`/`usuario_papel`): entram `tesouraria` e `diretoria`. `financeiro.acesso_usuario` deixou de existir, e o admin do financeiro virou tesouraria + diretoria. Administrar o financeiro é do `admin` geral.
- **Auditoria numa trilha só** (`log_auditoria`, com `modulo`, `antes` e `depois`), imutável por gatilho. Cada role de aplicação só lê e grava o próprio `modulo` (RLS).
- **Escrita do financeiro em tabela de pessoas**, e só esta:
  - INSERT na própria trilha;
  - INSERT e DELETE em `usuario_papel`, limitados por política aos papéis `tesouraria` e `diretoria` — a `financeiro_app` não consegue conceder `admin`.
- **O que substitui a separação por schema contra a Data API do Supabase:**
  - RLS ligado em toda tabela, com política só para as roles de aplicação;
  - nenhum GRANT para `anon`, `authenticated` e `service_role`, inclusive nos default privileges do `public`.

  Tabela nova, de qualquer módulo, nasce com RLS, política e GRANT explícitos. Não há default privilege para as roles de aplicação no `public`, porque valeria também para as tabelas do outro módulo.

## Superfície pública (o que `financeiro` pode referenciar)

### Tabela `projeto`

| Campo | Tipo | Estável? | Observação |
|---|---|---|---|
| `id` | inteiro/UUID | **Sim, para sempre** | Nunca muda, nunca é reciclado, mesmo com projeto inativo. É a chave que o financeiro guarda para "este projeto" ao longo dos anos. |
| `nome` | texto | Sim | |
| `tipo` | enum: `edital_externo` \| `projeto_da_casa` \| `a_definir` | **Não fechado** | O terceiro tipo real ainda não foi confirmado pelo cliente (ver pergunta em aberto #1 abaixo) — o enum pode ganhar um valor novo. Não codificar lógica financeira que assuma só esses três. |
| `eixo` | texto/enum | Sim | educação / nutrição / apoio psicossocial. **Nota para quem escrever a spec 002 (achado em revisão adversarial da spec 001):** a spec 001 criou uma tabela `eixo_atuacao`/`organizacao_eixo` (M:N) só para as necessidades de `organizacao` — **não copie esse padrão por precedente**. `projeto.eixo` já é campo escalar, estável e prometido ao financeiro nesta linha; virar M:N quebraria esse contrato (o financeiro só tem `GRANT` nas colunas de `projeto`/`ciclo`, não em `eixo_atuacao`). Se a spec 002 quiser vocabulário único entre `organizacao` e `projeto` (evitar `projeto.eixo` divergir do que `eixo_atuacao` lista), a opção que preserva a promessa acima é uma FK escalar (`projeto.eixo_atuacao_id → eixo_atuacao.id`, um valor só por projeto) — nunca uma tabela de junção. |
| `ativo` | booleano | Sim | Nunca vira `false` por exclusão — só por desativação explícita (RN01-análogo). Projeto inativo continua existindo e sendo referenciável. |

### Tabela `ciclo`

| Campo | Tipo | Estável? | Observação |
|---|---|---|---|
| `id` | inteiro/UUID | **Sim, para sempre** | |
| `projeto_id` | FK → `projeto.id` | Sim | |
| `ano` | inteiro | Sim | |
| `data_inicio`, `data_fim` | data | Sim | Vigência do ciclo — pergunta em aberto #3 sobre alinhamento com ano fiscal. |
| `status` | enum: `planejado` \| `em_execucao` \| `encerrado` | Sim | Um ciclo `encerrado` vira somente-leitura do lado de pessoas — ver pergunta em aberto #5. |
| `vagas` | inteiro | Sim, mas relevância pro financeiro é pergunta em aberto | Ver #4. |
| `renovacao_de_ciclo_id` | FK → `ciclo.id`, nullable | Sim | Cadeia de continuidade entre ciclos do mesmo projeto — usar isso, não `ano`, para rastrear "o mesmo projeto ao longo do tempo" dentro de um ano específico. |

## Mecanismo técnico

Mesma instância Postgres (`docker-compose.yml` na raiz local; um projeto Supabase só em staging/produção), schemas `pessoas` e `financeiro` separados. `financeiro` lê `pessoas.projeto`/`pessoas.ciclo` via FK entre schemas ou consulta direta, com uma **role de banco somente leitura** — **`financeiro_app`**, criada em 2026-10-06 —, concedida (`GRANT SELECT`) apenas nessas duas tabelas (mais a leitura mínima de conta descrita na ampliação de 2026-10-06) — nunca acesso amplo ao schema `pessoas` inteiro (lá moram `crianca`, `familia`, `atendimento_conteudo`, dados protegidos por LGPD/ECA que o financeiro não tem motivo para ver). Esse GRANT é gerenciado por uma migration do módulo pessoas, revisada com atenção redobrada por afetar outro módulo — hoje a **`0007_leitura_do_financeiro.py`**.

> **Limite honesto desta fronteira, encontrado em revisão adversarial (2026-09-08) — precisa de decisão dos dois times.** Tudo descrito acima restringe a *role de aplicação* do financeiro. Mas um projeto Supabase tem **uma única role administrativa** (`postgres`), e o time do financeiro precisa dela para rodar as próprias migrations no schema `financeiro`. Essa é a mesma role que é **dona de todas as tabelas de `pessoas`**. Consequência direta, hoje: o time financeiro tem leitura e escrita irrestritas sobre todo dado de criança e família, e pode alterar `log_auditoria` (o que RN14 diz que ninguém pode) — não por má-fé, por topologia.
>
> Isso é diferente do limite já reconhecido no `plano.md` da spec 001 §5 ("não protege contra credencial de superusuário"): lá se fala de *um* time com *uma* credencial admin, regido pela mesma constituição. Aqui são **dois times independentes**, e o `financeiro/README.md` diz explicitamente que aquele time é livre para escolher o próprio processo.
>
> Três saídas possíveis, e é decisão conjunta, não do lado de pessoas sozinho: (a) dois projetos Supabase separados, com a integração virando API ou réplica em vez de referência entre schemas; (b) uma role administrativa por módulo, com ownership separado por schema (exige provisionamento manual, o Supabase não faz isso por padrão); (c) aceite formal registrado, assinado pelos dois lados, reconhecendo que a separação é organizacional e não técnica. **Enquanto isso não for decidido, não colocar dado real de criança no banco.**
>
> **Agravante confirmado em 2026-09-15, nas docs do Supabase:** no plano Free não existem o papel Read-only nem papéis por projeto, e o papel Developer roda qualquer SQL no SQL Editor. Ou seja: quem do financeiro for membro da organização no Supabase lê e altera tudo em `pessoas` **sem precisar de senha nenhuma**. Separar só as credenciais não resolve enquanto os dois times estiverem na mesma organização.
>
> **DECIDIDO em 2026-09-22 — saída (c), aceite formal.** O time optou por **uma organização e um projeto Supabase só**, compartilhado com o financeiro, confiando no time de desenvolvimento. É a opção mais fraca tecnicamente, e foi escolhida sabendo disso. O que isso significa, escrito para não ser esquecido depois: **a separação entre os dois módulos é organizacional, não técnica** — qualquer pessoa com acesso ao painel do projeto lê e altera todo dado de criança e família, e pode alterar `log_auditoria`, que a RN14 diz que ninguém pode. Nenhum controle deste repositório impede isso.
>
> Consequências práticas desta decisão, que continuam valendo:
> - **quem entra e quem sai da organização no Supabase vira controle de acesso a dado de criança** — precisa de alguém responsável por revisar a lista, e de remoção imediata quando alguém deixa o projeto;
> - **a trilha de auditoria não é prova forte contra quem tem o painel** — ela protege contra bug e contra a própria aplicação, não contra acesso administrativo;
> - **o conteúdo psicossocial (spec 007) deveria ser cifrado na aplicação**, com a chave fora do banco: é a única mitigação que sobrevive a esta decisão, e vale decidir antes daquela spec, não durante;
> - **credencial vazada é incidente dos dois times** — rotação em `pessoas/docs/RUNBOOK_ROTACAO.md`, e a senha do `postgres` é a mesma para os dois lados.

Autenticação de aplicação (login humano, RBAC de `admin`/`coordenacao`/etc.) **não é compartilhada** — cada módulo mantém seu próprio `usuario`. Se o backend do financeiro precisar chamar alguma rota HTTP do backend de pessoas no futuro (além do acesso direto ao banco), isso exige um mecanismo de serviço-a-serviço próprio (API key ou client credential), ainda não definido — não inventar um agora sem necessidade concreta.

### Ampliação de 2026-10-06 — leitura mínima de conta, para autenticação

O sistema tem **um login só**, e ele mora no módulo pessoas: `usuario`, `papel` e `usuario_papel` vivem no schema `pessoas`, e é o backend de lá que emite o JWT. O backend do financeiro precisa saber quem é o portador de um token que ele não emitiu.

Duas saídas foram comparadas (`financeiro/docs/PADROES_TECNICOS.md` §3). **Escolhida a validação local do token**, porque a alternativa — o financeiro chamar `GET /api/v1/auth/eu` do pessoas a cada requisição — empilharia dois *cold starts* do plano gratuito do Render (30 a 60 s cada) na primeira requisição do dia, e faria o portal financeiro cair junto quando o backend de pessoas caísse.

Superfície concedida, e nada além:

| Tabela | Colunas | Para quê |
|---|---|---|
| `pessoas.usuario` | **só** `id`, `nome`, `email`, `ativo` | identificar quem está logado e recusar acesso revogado no próximo request |
| `pessoas.usuario_papel` | todas | saber os papéis atuais |
| `pessoas.papel` | todas | traduzir papel para código |

**`senha_hash` está fora do `GRANT`, por coluna.** É isto que torna a escolha aceitável: mesmo que o backend do financeiro seja comprometido, ele não lê hash de senha da equipe. Há asserção de catálogo verificando isso (`pessoas/backend/scripts/testa_privilegios.py`), e ela falha se alguém conceder.

O que isso **não** concede: nenhuma escrita, em nenhuma tabela de `pessoas`; e nenhum acesso a `log_auditoria` (imutável por RN14), `organizacao`, `eixo_atuacao` ou `limite_login`. Verificado por asserção negativa, porque um `GRANT` amplo feito no SQL Editor "para desbloquear rápido" não apareceria em nenhum outro teste.

**O `JWT_SECRET` passa a ser compartilhado entre os dois serviços.** Consequência aceita: vazamento de um lado compromete os dois. Na prática o procedimento não muda — rotacionar a chave já desloga todo mundo dos dois módulos de qualquer forma (`pessoas/docs/RUNBOOK_ROTACAO.md`), mas agora precisa ser trocada **nos dois serviços do Render**, não só num.

### Ampliação de 2026-11-28 — leitura mínima da equipe de projeto

Pessoas continua sendo a fonte e proprietária exclusiva de `public.projeto_membro`, incluindo concessão, troca e remoção de vínculos. A migration `0010_leitura_equipe_financeiro.py` concede a `financeiro_app` somente `SELECT` nas colunas `projeto_id`, `usuario_id` e `papel`, com política RLS de leitura. Nenhuma outra coluna ou tabela de Pessoas é adicionada ao contrato. O Financeiro consulta os vínculos diretamente em cada requisição; não mantém cópia nem cache. Portanto, a remoção do vínculo por Pessoas afeta a próxima requisição. Essa leitura prepara uma integração futura: esta mudança não implementa autorização financeira por projeto.

## O que **não** está nesta superfície, nunca

Orçamento, rubrica, despesa, nota fiscal, fonte de recurso, conciliação bancária, edital/proposta — tudo isso mora inteiramente no schema `financeiro`, referenciando `projeto_id`/`ciclo_id`. Pessoas nunca ganha campo financeiro no seu schema.

## Perguntas em aberto — resolver com o time de financeiro antes de implementar o acesso

1. O `tipo` do projeto (edital externo / projeto da casa / terceiro tipo ainda desconhecido pelo cliente) determina qual fluxo financeiro se aplica? Se sim, o valor do terceiro tipo pode depender de uma necessidade financeira, não só operacional — avisar o time de pessoas assim que souberem.
2. O campo `responsavel` do projeto — que existe no backlog de pessoas (US-05) mas ainda não foi formalizado no schema — precisa ser a mesma pessoa que aprova/assina do lado financeiro? Se sim, isso é outro ponto de costura (provavelmente via um cadastro de funcionário, ainda não modelado em nenhum dos dois módulos).
3. O ano fiscal do financeiro corresponde exatamente a `ciclo.data_inicio`/`data_fim`, ou pode divergir (ex.: verba aprovada num ano cobre atividade que só começa no ciclo seguinte)?
4. `ciclo.vagas` importa para algum cálculo financeiro (ex.: financiamento per capita)?
5. Quando um `ciclo` muda para `encerrado`, o financeiro precisa ser notificado ativamente (ex.: para disparar prestação de contas) ou basta consultar sob demanda?

## Histórico de mudanças

_(preencher conforme o contrato evoluir: data, o que mudou, quem validou de cada lado)_

| Data | Mudança | Validado por (pessoas) | Validado por (financeiro) |
|---|---|---|---|
| — | Rascunho inicial, unilateral (lado pessoas) | — | — |
| 2026-09-08 | Trocado Neon por Supabase como provedor do Postgres compartilhado. Mecanismo técnico não muda (mesma instância, mesmos schemas, mesmo GRANT SELECT) — só onde a instância mora | pessoas (a validar) | — |
| 2026-09-15 | Projeto Supabase recriado em **`us-east-1` (N. Virginia)**, substituindo o de `us-west-2` (sem dado real). Os dois backends fazem deploy em Virginia para ficar ao lado do banco: pessoas no Cloud Run `us-east4`, financeiro no Render/Railway região Virginia. Mecanismo técnico não muda. Motivo em `pessoas/docs/PADROES_TECNICOS.md` §1 | pessoas | acordo repassado verbalmente ao time de pessoas — a formalizar |
| 2026-10-06 | **Role `financeiro_app` criada** e a superfície do contrato (`projeto`, `ciclo`) finalmente concedida — ela nunca tinha sido, porque dependia de saber o nome da role. **Superfície ampliada** com leitura mínima de conta para autenticação (`usuario` só em `id`/`nome`/`email`/`ativo`, `usuario_papel`, `papel`), com `senha_hash` deliberadamente fora. Tudo em `pessoas/backend/migrations/versions/0007_leitura_do_financeiro.py`, com asserções positivas e negativas em `scripts/testa_privilegios.py`. **`JWT_SECRET` passa a ser compartilhado entre os dois serviços** | pessoas | Paulo, acumulando os dois papéis — ver nota abaixo |
| 2026-11-10 | **Schema único `public`** (seção "Schema único"): as tabelas dos dois módulos saem dos schemas `pessoas` e `financeiro` (migrations `0008_public` e `0002_public`); papéis e auditoria unificados; FKs reais do financeiro para `projeto`, `ciclo` e `usuario`; RLS e revoke da Data API no lugar da separação por schema. Formato final segue o `public` montado no Supabase | **pendente** | Gabriel Vieira |
| 2026-11-28 | **Leitura mínima de equipe:** Pessoas mantém a propriedade de `projeto_membro`; `financeiro_app` lê apenas `projeto_id`, `usuario_id` e `papel` via SELECT com RLS. Revogações valem na requisição seguinte. Migration `0010_leitura_equipe_financeiro.py`; sem autorização por projeto nesta entrega | validação formal pendente | validação formal pendente |

> **Nota sobre a validação de 2026-10-06.** O contrato pede revisão de alguém de cada time. Nesta data, quem manteve os dois módulos foi a mesma pessoa, então a mudança foi aprovada acumulando os dois papéis. Está registrado assim, e não como "validado pelos dois times", porque não foi isso que aconteceu — e quem ler isto em dezembro precisa saber a diferença.
