# Padrões técnicos

> Como construir, não o quê construir. O "quê" vem do `CONTEXTO_MDCA.md` e das specs em `specs/`. O que nunca muda está em `specs/000-constituicao.md` — este documento pode evoluir por PR normal (não precisa da mesma unanimidade da constituição), mas mudar um padrão aqui depois que o código já existe tem custo real: discuta antes de trocar.

## 0. Como este documento se relaciona com SDD e com o backlog

- O backlog (`MDCA_Pessoas_Requisitos (1).docx`, épicos/US, MoSCoW, pontos, releases MVP/Fase 2/Fase 3) decide **o quê** construir e **em que ordem**.
- SDD (`CONTEXTO_MDCA.md` §11) formaliza **cada item** do backlog antes do código: `spec.md` → `plano.md` → `tarefas.md` → código.
- Este documento define **como** o código é escrito, testado e revisado, para qualquer spec.
- Numeração de spec segue o épico que ela cobre (`001-cadastro-usuario-acesso` = EP-01). Uma spec pode cobrir mais de uma US do mesmo épico; não crie uma spec por US isoladamente — com 6 pessoas isso é overhead sem ganho de coordenação real.
- **Caminho rápido para épico pequeno** (≲ 8 pontos no backlog, ex.: EP-08 Benefícios, EP-11 Alertas): `plano.md` e `tarefas.md` podem virar uma seção só dentro do próprio `spec.md`, em vez de três arquivos separados. Épicos estruturantes (EP-01 a EP-07, que definem schema compartilhado) mantêm os três documentos completos.

## 1. Stack (decidida — ver `CONTEXTO_MDCA.md` §8 para a topologia de hospedagem)

### Backend

| Camada | Escolha | Por quê |
|---|---|---|
| Linguagem | Python 3.12 | Já decidido pela turma. **Não usar 3.14 no ambiente local:** os pins de `pydantic-core` e `psycopg-binary` não têm wheel para 3.14 e a instalação quebra. Se a máquina só tiver outro Python, `uv venv --python 3.12 .venv` baixa o 3.12 sem mexer no sistema (foi o que destravou o ambiente em 2026-09-15). |
| Framework web | FastAPI | Já decidido. |
| ORM | SQLAlchemy 2.x (estilo declarativo) | Padrão de fato com FastAPI; integra direto com Alembic. |
| Migrations | Alembic, escopado ao schema Postgres `pessoas` (`version_table_schema="pessoas"`, `target_metadata` com `schema="pessoas"` nos models) | Já decidido (constituição §3). O Postgres é compartilhado com o financeiro (mesma instância, schema separado) — ver `../../CONTRATO-PROJETO-CICLO.md`; migration deste módulo nunca cria/altera nada fora do schema `pessoas`. |
| Validação/serialização | Pydantic v2 | Nativo do FastAPI; schemas em `backend/app/schemas/`. |
| Config | `pydantic-settings`, lida de variável de ambiente | Nunca `os.environ` espalhado pelo código — um único `Settings` em `backend/app/core/config.py`. |
| Autenticação | Fluxo de senha + **um único JWT de acesso**, sem refresh token, expiração generosa (8-12h, cobre um turno). **O corpo do login é JSON `{email, senha}`**, não o `form-urlencoded` `username`/`password` do `OAuth2PasswordRequestForm` (decidido em 2026-09-30, ao implementar): o formulário obrigaria nomes de campo em inglês e a única rota da API fora do JSON e fora do envelope de erro. A substância da decisão — fluxo de senha, um token de acesso, sem refresh — não mudou. | Simples, documentado, suficiente para "só equipe interna". Fluxo de refresh token bem feito (armazenamento, invalidação em logout, rotação) é fonte clássica de retrabalho num time de 6 sem necessidade real na elicitação — reavaliar só se aparecer uso contínuo por múltiplos dias sem novo login. |
| Hash de senha | `passlib[bcrypt]` | Caminho mais documentado com FastAPI; evita reinventar. |
| Proteção de login | Rate limit por contador atômico no Postgres (`pessoas.limite_login`, ver `specs/001-cadastro-usuario-acesso/plano.md` §2.8/§4) — **não** `slowapi`/memória de processo | Um contador em memória (por instância) não sobrevive a múltiplas instâncias nem ao reinício do processo — no plano gratuito do Render o serviço dorme e sobe de novo o tempo todo — e foi descartado em revisão adversarial da spec 001. Nenhum endpoint de login existe sem alguma proteção contra força bruta — ver Definition of Done §8. |
| Cliente de storage (R2) | `boto3` (R2 é compatível com S3) | Mesma API do guia de referência. |
| Testes | `pytest` + `pytest-asyncio` + `httpx` (`TestClient`) | Padrão do ecossistema FastAPI. |
| Lint + format | `ruff` (lint) + `ruff format` (formatação) | Uma ferramenta só, reduz configuração e discussão de estilo em code review (constituição §8: formatação nunca é assunto de review). |
| Type checking | `mypy`, recomendado mas não bloqueante no CI inicialmente | Ganha valor conforme o código cresce; não travar o MVP nisso. |
| Dependências | `requirements.txt` (prod) + `requirements-dev.txt` (dev/test) | Compatível com o build automático do Render (`pip install -r requirements.txt`, sem Dockerfile) — Poetry exigiria passo extra de export. |

### Frontend

| Camada | Escolha | Por quê |
|---|---|---|
| Framework | React 19 + TypeScript | Maior familiaridade entre estudantes de Engenharia de Software hoje; muita documentação para onboarding rápido de voluntário/aluno novo. **Era React 18 aqui até 2026-09-27**; passou para 19 porque o protótipo de telas do time do financeiro já é React 19 e não havia motivo para rebaixá-lo. |
| Build | Vite | Build command simples para o Cloudflare Pages (`npm run build`, saída `dist/`). |
| Roteamento | React Router | Padrão de fato em SPA React. |
| Dados do servidor | TanStack Query (React Query) | Cache e revalidação de chamadas à API sem estado global manual. |
| Formulários | React Hook Form + Zod | Validação no frontend espelhando os schemas Pydantic do backend. |
| Estilo | **CSS do design system da MDCA** (`src/estilos/`, copiado do repositório do protótipo) | **Era Tailwind até 2026-09-29.** O time do financeiro refatorou o protótipo e hoje mantém um design system de verdade: `tokens.css` + `componentes.css`, 1200 linhas, com tema claro/escuro e densidade. Reescrever aquilo em utilitários Tailwind criaria um fork que passaria a divergir a cada mudança de identidade visual. Consumimos o arquivo deles; o que é só nosso vai em `src/estilos/nosso.css`. |
| Testes | Vitest + Testing Library | Integra nativamente com Vite. |
| Lint + format | ESLint + Prettier | Padrão do ecossistema; formatação também não é assunto de review aqui. |
| Estado global | Evitar biblioteca dedicada (Redux etc.) | React Query cobre estado de servidor; `Context` só para sessão/auth. Não introduzir gerenciador de estado global sem uma necessidade concreta que apareça no código. |

Nenhuma dessas escolhas de frontend/backend estava travada por nenhum documento anterior — são recomendação para fechar o padrão hoje. Se alguém discordar com razão técnica, é PR de discussão neste arquivo, não desvio silencioso no código.

### Esqueleto de pastas do frontend

Com 6 pessoas mexendo em telas diferentes ao mesmo tempo, definir isso agora evita que cada um invente sua própria convenção de onde fica a integração com a API:

```
frontend/src/
  api/          # cliente HTTP (cliente.ts) + hooks do TanStack Query, um arquivo por recurso (criancas.ts, matriculas.ts...)
  auth/         # sessão, papéis e proteção de rota — o único estado global do app
  components/   # componentes reutilizáveis, sem lógica de negócio
  pages/        # uma pasta por tela/rota
  hooks/        # hooks compartilhados que não são de API
  types/        # tipos TypeScript compartilhados, espelhando os schemas Pydantic do backend
  testes/       # setup do Vitest e o helper renderizar() (teste de tela fica junto da tela)
```

**O esqueleto existe e está no ar desde 2026-09-27** — `frontend/` tem Vite, Tailwind com os tokens da identidade MDCA 1.0, roteamento, sessão, cliente de API e a tela de login, com `lint`, `test` e `build` limpos. Como adicionar tela, onde cada arquivo mora e o que nunca pode entrar: **[`GUIA_FRONTEND.md`](./GUIA_FRONTEND.md)**. Regras em formato curto para agentes de codificação: `frontend/CLAUDE.md` e a skill `.claude/skills/tela-nova/`.

Versões fixadas no `package.json`: React 19.3, Vite 8.3, TypeScript 5.9, React Router 7.18, TanStack Query 5.104, Vitest 5.0, Phosphor Icons 2.1 (a biblioteca de ícones do design system). **TypeScript ficou no 5.9, não no 7.0**, porque o `typescript-eslint` 8.70 ainda não o suporta — subir os dois é um PR só, quando der.

O ESLint carrega três regras que não são de estilo e sim do projeto: proíbe `localStorage`/`sessionStorage` (token e dado pessoal só em memória), proíbe `console.log` (vaza dado pessoal no DevTools — constituição §1) e mantém as regras de hooks. Foram verificadas por mutação: quebrar cada uma faz o `npm run lint` falhar.

### Região de hospedagem — tudo em North Virginia (decidido em 2026-09-15)

| Serviço | Região |
|---|---|
| Supabase (Postgres compartilhado) | **`us-east-1`** (N. Virginia). Escolher a região *específica*, não a opção geral "East US", que não garante o local exato. |
| Render (backend deste módulo) | **`virginia`** (US East / N. Virginia) |
| Cloudflare R2 | location hint **`enam`** (leste da América do Norte) |
| Cloudflare Pages | Rede de borda global, sem região a escolher |
| Módulo financeiro (Render, workspace próprio) | `virginia` — o time do financeiro acompanha esta decisão |

> **Provedor do backend trocado em 2026-09-29: Cloud Run → Render.** O Google Cloud passou a exigir depósito de R$ 150 para ativar o faturamento. A região continua N. Virginia, agora como `virginia` do Render — o raciocínio abaixo não muda, só o nome do provedor. Detalhes e comparativo: `DEPLOY.md`.

**Por que não São Paulo**, mesmo com Supabase (`sa-east-1`) e provedores tendo região lá:

- **A latência que pesa é backend↔banco, não usuário↔backend.** Cada requisição faz várias consultas (usuário e papéis a cada request por causa da revogação imediata, a operação, o INSERT de auditoria), e cada uma paga a ida e volta. O banco é um só para dois backends, e **Render e Railway não têm região na América do Sul** — com o banco em São Paulo, o financeiro pagaria ~120 ms *por consulta*. Em Virginia os dois backends ficam ao lado do banco e o custo vira uma ida e volta por requisição do usuário.
- O Render **não tem região na América do Sul**: as opções são Oregon, Ohio, Virginia, Frankfurt e Singapura (verificado em 2026-09-29). `virginia` é a única que fica ao lado do banco; `oregon`, que é o padrão do painel, somaria ~70 ms **por consulta**.
- **Medido em 2026-09-15:** `SELECT 1` do Brasil até o pooler em `us-east-1` levou ~150–210 ms de ida e volta (mediana de 7, variando entre rodadas). É a ordem de grandeza que o usuário em Porto Alegre sente por requisição.
- **LGPD:** dado de criança armazenado fora do Brasil é transferência internacional (art. 33). O R2 não tem região na América do Sul, então essa condição existiria mesmo com o banco em São Paulo — precisa ser registrada e justificada de qualquer forma (`CONTEXTO_MDCA.md` §15).

A região de um projeto Supabase **não muda depois de criado** — trocar é criar projeto novo e migrar (foi o que se fez com o projeto anterior, em `us-west-2`, enquanto ainda não tinha dado real). A decisão volta a ser São Paulo se o financeiro sair de Render/Railway para algo com região no Brasil, ou se a ONG/orientação exigir dado fisicamente no país — neste caso o R2 também precisa ser trocado.

### Plano Free do Supabase — limites que mudam decisões (verificados em 2026-09-15)

| Limite | Consequência para nós |
|---|---|
| **Não faz backup nenhum** (backup diário só a partir do Pro, guardado por 7 dias) | Backup próprio, plano B: `docs/BACKUP.md`. |
| **Pausa o projeto depois de ~7 dias de pouca atividade**, com e-mail de aviso ao dono uma semana antes; os dados sobrevivem e a restauração é manual | Risco concreto em férias escolares. O dump diário provavelmente conta como atividade, sem garantia documentada. O e-mail de aviso precisa chegar a alguém que leia. |
| **60 conexões no total** no banco (cerca de 13 já usadas pelo próprio Supabase), 200 clientes no pooler | Pool pequeno por instância (§6). No plano gratuito do Render é uma instância por serviço, logo 5 conexões por módulo. O financeiro divide as mesmas 60. |
| **Sem papel Read-only e sem papéis por projeto**; o papel Developer roda qualquer SQL no SQL Editor | Quem é membro da organização no Supabase lê e altera todo dado de criança, com ou sem senha. Ver `../../CONTRATO-PROJETO-CICLO.md`. |

O Pro (US$ 25/mês por organização) resolve backup e pausa, não o terceiro nem o quarto ponto. Decisão atual: seguir no Free enquanto a MDCA não assumir o custo.

### Segurança adicional em trânsito

Conexão com o Postgres (Supabase) sempre com TLS obrigatório (`sslmode=require` na `DATABASE_URL`). Não adicionar criptografia de coluna adicional (ex.: para CPF, endereço) na v1 — decisão aceita dado o prazo do semestre; revisitar se a MDCA ou uma auditoria formal exigir mais.

### Role de banco do módulo financeiro (instância compartilhada)

A role/usuário Postgres do backend deste módulo (`pessoas`) tem acesso total só ao schema `pessoas`. A role do financeiro recebe `GRANT SELECT` **só** em `pessoas.projeto` e `pessoas.ciclo` — nunca acesso amplo ao schema `pessoas` (onde moram `crianca`, `familia`, `atendimento_conteudo`). Esse GRANT é uma migration deste módulo, revisada com mais cuidado que uma migration comum por afetar outro time — ver `../../CONTRATO-PROJETO-CICLO.md`.

**Nome da role deste módulo: `pessoas_app`** — é a conexão que o backend usa (`DATABASE_URL`). Decidido na spec 001 (`specs/001-cadastro-usuario-acesso/plano.md`), registrado aqui porque é convenção transversal, não específica daquela spec.

### Reforço de banco para RN01/RN08/RN13/RN14 — obrigatório, não opcional (Definition of Done)

Duas regras de negócio deste projeto (RN01/RN13 — nunca excluir uma "pessoa"; RN14 — log de auditoria imutável; RN08 — conteúdo psicossocial nunca vaza pela auditoria) são fortes demais para depender só de disciplina de código. Toda spec que criar a tabela relevante **precisa** fazer o seguinte na própria migration, e isso é item de checklist de PR (§4) e de Definition of Done (§8), não sugestão:

- **`DELETE` não é concedido por padrão — é a exceção, e precisa de `GRANT` explícito.** A migration `0002` fixou `ALTER DEFAULT PRIVILEGES IN SCHEMA pessoas REVOKE DELETE ON TABLES FROM pessoas_app`: toda tabela criada daqui em diante nasce com `SELECT`/`INSERT`/`UPDATE` para a role de runtime, **sem `DELETE`**. Consequência prática, e é o ponto: uma tabela sob RN01/RN13 (`crianca`, `familia`, `funcionario`, `voluntario`) já nasce protegida sem ninguém precisar lembrar de nada.

  A versão anterior desta regra fazia o oposto (default permissivo + `REVOKE` manual por tabela) e foi corrigida em revisão adversarial: esquecer o `REVOKE` era um buraco de segurança silencioso, que nenhum teste pegava porque a aplicação funcionava normalmente. Com o default restritivo, esquecer o `GRANT` quebra alto e cedo — erro de permissão no primeiro teste do endpoint, em desenvolvimento.

  Portanto: se uma tabela nova **precisa** de `DELETE` (é a minoria — hoje só `usuario_papel`, `limite_login` e `organizacao_eixo`), a migration que a cria concede explicitamente, com justificativa no comentário:
  ```sql
  GRANT DELETE ON pessoas.<tabela> TO pessoas_app;  -- por que esta tabela precisa
  ```
  Teste de regressão obrigatório no CI: conectar como `pessoas_app` e verificar que `DELETE` falha nas tabelas de pessoa. Além disso, **existe desde 2026-10-29** a checagem central pelo catálogo: `scripts/testa_privilegios.py` falha se a `pessoas_app` tiver `DELETE` em qualquer tabela do schema fora da allowlist `TABELAS_COM_DELETE` (hoje `usuario_papel`, `limite_login`, `organizacao_eixo`, `dia_atividade`) — imune a esquecimento, sem lista de tabelas proibidas escrita à mão. Tabela nova que precise de `DELETE` entra na allowlist, com justificativa no PR.
- **`log_auditoria`** (criada uma vez, na spec 001) já nasce com:
  ```sql
  REVOKE UPDATE, DELETE ON pessoas.log_auditoria FROM pessoas_app;
  GRANT INSERT, SELECT ON pessoas.log_auditoria TO pessoas_app;
  ```
  com o mesmo teste de regressão. Nenhuma spec futura recria isso — só a spec 001 tem essa migration. **Desde a migration 0004**, esse `INSERT` é **por coluna** (`usuario_id, acao, entidade, entidade_id, detalhes_json`): `id` e `ocorrido_em` só vêm do banco. RN14 impede editar; isso impede forjar um registro com data antiga.
- **Toda coluna que registra "quando" e que o banco preenche sozinho** (`criado_em`, `atualizado_em`, `concedido_em`, e as das próximas specs, como `registrado_em`) fica **fora** do que a `pessoas_app` escreve. O default de privilégio da 0002 concede a tabela inteira, então a migration que cria a tabela faz `REVOKE INSERT, UPDATE ON <tabela>` e depois `GRANT INSERT (...), UPDATE (...)` só nas colunas editáveis. A ordem importa: `REVOKE` de tabela também apaga o privilégio de coluna. Tabela sem `UPDATE` legítimo (ex.: vínculo que só se cria e apaga) não recebe `UPDATE` nenhum. Referência: `specs/001-cadastro-usuario-acesso/plano.md` §2.9, e os casos correspondentes em `backend/scripts/testa_privilegios.py`.
- **Toda tabela com `atualizado_em`** ganha, na mesma migration, `CREATE TRIGGER tg_<tabela>_atualizado_em BEFORE UPDATE ON pessoas.<tabela> FOR EACH ROW EXECUTE FUNCTION pessoas.definir_atualizado_em()` (função criada na 0004). O model declara `server_onupdate=FetchedValue()`, nunca `onupdate=` — `onupdate` só vale para `UPDATE` feito pelo ORM.
- **`pessoas_backup` lê toda tabela nova sozinha** (default de privilégio da 0005), e `scripts/testa_privilegios.py` falha se ela ganhar qualquer escrita — inclusive por coluna ou em sequência. Nenhuma migration precisa lembrar dela; nenhuma deve conceder nada a mais.
- **View nova precisa de `REVOKE` explícito.** O default de privilégio alcança views, e numa view auto-atualizável o Postgres checa a permissão na tabela base **como dono da view** — ou seja, uma view de conveniência reabre tudo que o privilégio por coluna fechou. O teste de privilégio falha se qualquer view do schema for escrivível pela `pessoas_app`.
- **A conferência é por catálogo, não por lista escrita à mão:** `scripts/testa_privilegios.py` falha se a `pessoas_app` puder escrever em qualquer coluna identity ou com `DEFAULT`, em qualquer tabela do schema. Precisar escrever numa coluna com default é exceção: entra na allowlist do script, com justificativa no PR.
- **Toda tabela de conteúdo confidencial** (hoje, só `atendimento_conteudo`, spec 007) tem seu nome adicionado à constante `ENTIDADES_CONFIDENCIAIS` em `backend/app/services/auditoria.py` **na mesma PR** que cria a tabela — é isso que faz `registrar()` (o único ponto de escrita em `log_auditoria`, ver plano da spec 001 §5) descartar `detalhes_json` para essa entidade, independentemente do que o código do endpoint tentar passar. Use a constante compartilhada (`from app.services.auditoria import ENTIDADE_ATENDIMENTO_CONTEUDO`, não a string literal `"atendimento_conteudo"` reescrita à mão) para um erro de digitação virar erro de importação, não um vazamento silencioso. **Teste obrigatório dessa PR:** uma escrita em `atendimento_conteudo` gera entrada em `log_auditoria` com `detalhes_json IS NULL`, mesmo que o código do endpoint tente passar algo.
- **Todo campo sensível-mas-não-confidencial** (hoje, só `usuario.senha_hash`) tem seu nome adicionado à constante `CAMPOS_NUNCA_LOGADOS` no mesmo arquivo — diferente do ponto acima (que descarta `detalhes_json` inteiro por causa da *tabela*), este filtra por *nome de campo*, então vale para qualquer tabela que um dia tiver uma coluna com esse nome. RN09 permite logar valor anterior/novo de campos alterados para entidades não confidenciais — isso não é um convite para acumular hash de senha, token de sessão, ou qualquer segredo técnico numa tabela retida por 20 anos só porque um diff genérico de campos os incluiria. Ver `specs/001-cadastro-usuario-acesso/plano.md` §5 para a implementação de referência.
- **Nenhum endpoint expõe estatística de `pessoas.limite_login` por chave individual** (ver `specs/001-.../plano.md` §2.8) — essa tabela existe só para a decisão interna de rate limit; um endpoint que devolvesse "quantas tentativas falhas para este e-mail" viraria um oráculo de existência de conta por outra via que não o próprio login.

### Data API do Supabase (PostgREST) — desde 2026-11-10 as tabelas estão no `public`, protegidas por RLS e por nenhum GRANT

> **Mudou em 2026-11-10 (migration `0008_public`).** Os dois módulos passaram a viver no schema `public`, que a Data API expõe por padrão. A proteção deixou de ser "o schema não está exposto" e passou a ser:
> - **RLS ligado em toda tabela**, com política só para as roles de aplicação (`pessoas_app`, `pessoas_backup`, `financeiro_app`). `anon`, `authenticated` e `service_role` não têm política: mesmo que um GRANT vaze, não leem linha nenhuma.
> - **Nenhum GRANT para `anon`, `authenticated` e `service_role`**, nem nos default privileges do `public` (a migration os revoga).
> - **Tabela nova nasce com RLS, política e GRANT explícitos** na própria migration, e entra em `app/core/db.py::TABELAS_DO_MODULO`. `scripts/testa_privilegios.py` e `scripts/valida_ambiente.py` reprovam tabela sem RLS e qualquer GRANT para os roles da Data API.
>
> O texto abaixo é o histórico de quando o schema era `pessoas`.

O Supabase expõe automaticamente uma API REST sobre o Postgres, alcançável pela **publishable key** (a antiga *anon key*), que é pública por design — vai no bundle do frontend. A única autorização nesse caminho é Row Level Security, e **nenhuma tabela deste módulo tem RLS habilitado**. Ou seja: se o schema `pessoas` for exposto nessa API, o cadastro de crianças fica legível por qualquer pessoa que tenha a chave pública, sem passar por nenhuma linha do nosso backend, sem autenticação e sem auditoria — contornando por fora a constituição §1 e §6.

**Estado verificado empiricamente em 2026-09-08** (não é suposição — foi testado contra o projeto real):

- O PostgREST responde `Only the following schemas are exposed: public, graphql_public` — `pessoas` **não** está exposto.
- As roles `anon`, `authenticated` e `service_role` **não têm `USAGE`** no schema `pessoas`, nem nenhum privilégio nas suas tabelas (a migration 001 concedeu só a `pessoas_app`).
- O schema `public` está **vazio** — nenhuma tabela nossa caiu lá por acidente.

**Reverificado em 2026-09-15 no projeto novo (`us-east-1`)** com `scripts/valida_ambiente.py`: `anon`, `authenticated` e `service_role` sem `USAGE` em `pessoas`, nenhum grant de tabela para eles, `public` sem tabelas. A resposta HTTP do PostgREST (lista de *Exposed schemas*) **não** foi refeita no projeto novo — conferir no dashboard (Settings → API).

São três camadas independentes, e nenhuma delas é garantida por código: as duas primeiras se desfazem com um clique no dashboard (Settings → Data API → Exposed schemas) ou um `GRANT USAGE ON SCHEMA pessoas TO anon;` no SQL Editor. Por isso, **item de Definition of Done de qualquer spec que crie tabela com dado pessoal**:

- Conferir que `pessoas` continua fora de *Exposed schemas* — no painel de 2026 isso fica em **Settings → Data API** (a antiga aba "Settings → API" virou só *API Keys*).
- Conferir que `anon`/`authenticated` continuam sem privilégio no schema (`SELECT has_schema_privilege('anon','pessoas','USAGE')` deve dar `false`).
- Dado fictício de seed, teste e demonstração usa domínio `@exemplo.org` (ou `@exemplo.example`). Domínios reservados para teste — `.test`, `.invalid`, `.local`, `.localhost` — **são recusados** no cadastro, porque o validador de e-mail exige domínio globalmente entregável.
- Nunca criar tabela sem `schema="pessoas"` explícito — uma tabela que caia em `public` fica legível pela chave pública no mesmo instante. Os models estão protegidos (`MetaData(schema="pessoas")` em `core/db.py`), mas um `op.execute` com SQL cru não está.

**Nota sobre as variáveis `NEXT_PUBLIC_*`:** o `.env` de desenvolvimento tem `NEXT_PUBLIC_SUPABASE_URL`/`NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, coladas do snippet padrão do Supabase. Elas não são usadas por nada neste backend (nosso frontend é Vite, não Next.js, e o caminho de acesso a dados é o nosso próprio backend, não o SDK do Supabase). Não são segredo — a publishable key é pública por definição —, mas deveriam sair do `.env` do backend para não sugerir que existe um caminho de acesso alternativo suportado.

### Upload de arquivo — fora do esqueleto inicial

Ver decisão em `CONTEXTO_MDCA.md` §14: o MVP registra metadado de consentimento/documentação sem exigir upload do arquivo. Quando o upload real entrar (Fase 2/3), construir **uma vez só** um serviço de storage reutilizável (`backend/app/services/storage.py`: gera URL assinada de upload e de leitura via `boto3`/R2, sempre atrás da mesma checagem de RBAC do recurso dono do arquivo) — não implementar upload separadamente em cada spec que precisar dele (consentimento, documentos de RH).

## 2. Contrato de API

- Prefixo de versão: `/api/v1/...`.
- Recursos REST no plural, em português, espelhando o vocabulário do domínio: `/api/v1/criancas`, `/api/v1/ciclos`, `/api/v1/matriculas`.
- Verbos: `GET` (leitura), `POST` (criação), `PATCH` (atualização parcial). `DELETE` é **raramente exposto** — RN01/RN13 dizem que registro nunca é excluído; "desativar" é um `PATCH` de status, não um `DELETE`. Onde `DELETE` fizer sentido (ex.: cancelar algo que nunca chegou a existir de fato), justifique na spec.
- Erro em formato consistente:
  ```json
  { "erro": { "codigo": "string_estavel", "mensagem": "texto para humano", "detalhes": [] } }
  ```
- Paginação por envelope, parâmetros em português:
  ```
  GET /api/v1/criancas?pagina=1&tamanho=20
  { "itens": [...], "total": 137, "pagina": 1, "tamanho": 20 }
  ```
- **Nomes de campo na resposta saem em `camelCase`** (`eixoAtuacaoId`, `criadoEm`), embora sejam `snake_case` no Python e no banco. A conversão é automática, na borda (`app/schemas/comum.py::ModeloDaApi`), e não campo a campo — assim ninguém esquece. O vocabulário continua em português (PADROES §3); muda só a capitalização, para o frontend TypeScript não conviver com dois estilos. **Parâmetros de query seguem em `snake_case`/português** (`?pagina=`, `?projeto_id=`), como já estava.
- Datas: sempre UTC, formato ISO 8601 (`2026-09-01T00:00:00Z`) no armazenamento e na API. Conversão de fuso é responsabilidade do frontend. Lembrete de RN07: **data da atividade** (`data`) e **data do registro** (`criado_em`/`registrado_em`) são sempre campos distintos quando a entidade permitir lançamento retroativo.
- Autenticação via header `Authorization: Bearer <token>`. Toda dependência de autorização confere `usuario.ativo` a cada requisição — revogar acesso (US-04) precisa ser imediato, não esperar o token expirar.
- Documentação automática do FastAPI (`/docs`, `/redoc`) disponível em dev/staging; em produção, atrás de autenticação ou desabilitada — nunca pública, mesmo sendo "só documentação", porque expõe o formato de dados de criança.
- Endpoint que gera URL assinada de storage (consentimento, documento de RH) passa pela **mesma checagem de RBAC** do recurso a que o arquivo pertence — a URL assinada não é uma exceção de autorização, só uma forma de servir o binário.
- **Qualquer middleware de log de request/response (se um dia existir) exclui, sem exceção**: o corpo de `POST /api/v1/auth/login` (contém senha em texto puro por natureza) e o header `Authorization` de toda rota (contém o JWT). A constituição §1 já proíbe logar dado pessoal em log de aplicação "sem exceção" — senha em texto puro é o caso mais grave possível dessa regra, e um middleware de log genérico adicionado depois "só para depurar mais rápido" é o jeito mais provável de violá-la sem ninguém perceber. Nenhuma spec deste projeto adiciona esse tipo de middleware sem esta exclusão já configurada.

## 3. Convenções de nomenclatura de código

- Python: `snake_case` para funções/variáveis/módulos, `PascalCase` para classes.
- TypeScript: `camelCase` para variáveis/funções, `PascalCase` para componentes e tipos.
- Nome de domínio (entidade, campo de negócio) em português nos dois lados — `crianca`, `matricula`, `dataNascimento`. Nome técnico (utilitário, infra) em inglês — já definido na constituição §8.
- Um router por domínio no backend (`backend/app/routers/criancas.py`, `matriculas.py`...), espelhando os épicos do backlog.

## 4. Git e Pull Request

- Commits em português, formato `tipo(escopo): descrição breve` (inspirado em Conventional Commits). Tipos: `feat`, `fix`, `docs`, `refactor`, `test`, `chore`. Exemplo: `feat(matriculas): impede duplicidade de matrícula no mesmo ciclo`.
- Branch por spec: `feat/NNN-nome-da-spec`; correção pontual: `fix/NNN-descricao-curta`.
- Título do PR referencia a spec: `[001] Cadastro de usuários e RBAC`.
- Descrição do PR lista os critérios de aceite da spec atendidos por aquele PR (não precisa fechar a spec inteira num só PR — PR pequeno é preferível, conforme constituição §8).
- Checklist mínimo antes de pedir revisão: lint limpo, testes novos/alterados passando, migration incluída quando há mudança de schema, nenhum segredo no diff. Se a migration cria tabela "pessoa" (RN01/RN13) ou de conteúdo confidencial (RN08): reforço de banco/constante de §1 aplicado, com teste de regressão.
- Uma migration por PR; migration já mergeada nunca é editada — correção vira migration nova.

## 5. CI (mínimo esperado desde a Fase 0)

Ainda **não existe workflow de CI** — o único workflow do repositório é o de backup (`.github/workflows/pessoas-backup.yml`, que não roda teste nenhum). Enquanto não existir, as garantias abaixo dependem de alguém rodar os comandos à mão. Ordem de implementação por valor:

- **`alembic check`** — falha se os models divergirem do banco em tabela, coluna, tipo, índice ou constraint declarada no model. Roda contra o banco efêmero do CI, depois do `upgrade head`. **Limite verificado em 2026-09-15:** ele **não** enxerga o corpo de um `CHECK`, trigger apagado, `DEFAULT` removido nem `GRANT` alterado — foram feitas as quatro coisas num banco e o `alembic check` continuou dizendo "No new upgrade operations detected". Quem pega isso é `scripts/testa_privilegios.py` (que confere trigger, CHECK e privilégios pelo catálogo) junto com `tests/test_email_no_banco.py`; por isso os dois precisam rodar no CI, não só o `alembic check`.
- Checagem de migration: `alembic upgrade head` contra um banco **limpo e efêmero** — nunca o Supabase. Esse banco precisa ter os schemas e a role `pessoas_app` criados antes (o `infra/postgres-init/01-schemas.sql` faz isso; um CI que suba um Postgres cru sem esse script falha nos `GRANT`, porque a role não existe).
- Lint: `ruff check` (backend), `eslint` (frontend). Fixar a mesma versão de `ruff` do `requirements-dev.txt`, senão formatação vira assunto de review na primeira PR — o oposto do que a constituição §8 quer.
- Testes: `pytest` (backend), `vitest` (frontend). O `tests/conftest.py` recusa rodar contra banco remoto — o CI precisa exportar `DATABASE_URL` **e** `DATABASE_URL_MIGRATIONS` apontando para o **mesmo** Postgres efêmero (a segunda limpa o que os testes gravam, o que só a role dona pode; se apontarem para bancos diferentes, a suíte fica verde apagando o banco errado — a checagem recusa). O banco precisa ainda carregar a marca `COMMENT ON DATABASE ... IS 'descartavel: ...'`: estar em localhost não prova que é banco de teste, e a suíte apaga usuários e auditoria. O init do banco efêmero (`infra/postgres-init/01-schemas.sql`) cria `pessoas_app`, `pessoas_backup` e a marca — senão as migrations 0001 e 0005 falham e a suíte recusa rodar.
- **Ponto único de escrita em `log_auditoria`**: passo de grep que falha se aparecer `INSERT INTO ... log_auditoria` ou `insert(LogAuditoria` fora de `app/services/auditoria.py` (ver plano da spec 001 §5).
- **Regressão de privilégio**: `pessoas_app` não pode apagar usuário, alterar auditoria, escrever em `papel`/`alembic_version`, nem escrever em coluna de id ou de carimbo do banco (essa última é uma regra de catálogo, que vale também para as tabelas das próximas specs). **Já existe como script** — `python -m scripts.testa_privilegios` (de `backend/`); falta só virar passo do workflow. Ele exige o SQLSTATE `42501` especificamente, não "qualquer erro": um erro de sintaxe também faria a tentativa falhar e esconderia um privilégio que existe.
- Falha em qualquer um bloqueia o merge.

## 6. Variáveis de ambiente (nomes padronizados)

Documentar sempre em `backend/.env.example` (sem valor real) quando o backend existir. Nomes já reservados para não haver divergência entre specs:

```
ENVIRONMENT=local|staging|production
DATABASE_URL=            # role pessoas_app (runtime da aplicação — nunca tem CREATE no schema); sempre com sslmode=require
DATABASE_URL_MIGRATIONS= # só o Alembic lê; role com privilégio de criar/alterar tabela (dona dos objetos). Nunca lida em runtime.
JWT_SECRET=
JWT_EXPIRES_MINUTES=
CORS_ALLOWED_ORIGINS=
DB_POOL_SIZE=           # padrão 2 — conexões fixas por instância
DB_MAX_OVERFLOW=        # padrão 3 — conexões extras sob pico
R2_BUCKET=
R2_ACCESS_KEY_ID=
R2_SECRET_ACCESS_KEY=
R2_ENDPOINT_URL=
```

**Pool e instâncias:** o banco do plano Free tem 60 conexões para os dois módulos. Cada instância abre no máximo `DB_POOL_SIZE + DB_MAX_OVERFLOW` (5 por padrão). No plano gratuito do Render há **uma instância por serviço**, então o teto é 5 conexões — mais folgado que o arranjo anterior no Cloud Run, que permitia até 3 instâncias (15 conexões). O padrão do SQLAlchemy (5 + 10) esgotaria o banco com 3 instâncias. Se um dia faltar conexão com uso real, o próximo passo é o *Transaction pooler* só em runtime (`prepare_threshold=None` no psycopg) — a trava de admins usa lock de transação e continua funcionando nesse modo.

`JWT_SECRET` é rotacionado manualmente — trocar o valor invalida todo token emitido, forçando novo login em toda a equipe. O procedimento completo (o que se troca onde, em que ordem, e como conferir depois) está em `RUNBOOK_ROTACAO.md`, junto com o SQL de `infra/supabase-rotacao-de-credenciais.sql`.

**`DATABASE_URL` do Supabase — usar o "Session pooler", não a "Direct connection" (achado ao configurar o ambiente da spec 001):** a Direct connection do Supabase (`db.<ref>.supabase.co`) resolve **só em IPv6** por padrão (a menos que o projeto pague o add-on de IPv4). O Render e a maioria dos ambientes de CI/execução local são IPv4-only — a conexão falha com "Network is unreachable", não com erro de credencial, o que confunde o diagnóstico. Usar sempre o **Session pooler** (Project Settings → Database → Connection string → aba URI → modo "Session pooler"): resolve em IPv4, mantém suporte a `CREATE TABLE`/prepared statements (ao contrário do "Transaction pooler", que não serve para migration). Formato: `postgresql://postgres.<project-ref>:<senha>@aws-N-<região>.pooler.supabase.com:5432/postgres` — o prefixo `aws-0`/`aws-1` varia por projeto; copiar exatamente como o painel mostra. No `.env`, trocar o esquema para `postgresql+psycopg://` e acrescentar `?sslmode=require`. Confirmado por teste de conectividade direta durante o setup da spec 001.

**Cada role tem a própria senha, e nenhum segredo é reaproveitado.** `DATABASE_URL` leva a senha da `pessoas_app` (criada em `infra/supabase-provisionamento.sql`); `DATABASE_URL_MIGRATIONS` leva a senha do banco do painel do Supabase; `JWT_SECRET` é um terceiro valor. Senha repetida entre as duas URLs anula a separação de privilégio; `JWT_SECRET` igual a uma senha de banco faz um vazamento abrir as duas portas. Gerar com `openssl rand -hex 32` — hex não tem caractere que precise de escape na URL.

**Enquanto as migrations 0004/0005 não estiverem aplicadas no Supabase, `scripts/valida_ambiente.py` e `scripts/testa_privilegios.py` acusam FALHOU** nas checagens da role `pessoas_backup` e nos privilégios por coluna. É o resultado correto: eles descrevem o estado que o banco deve ter. Ver `specs/001-cadastro-usuario-acesso/tarefas.md`, Fase 2.

**Validar o `.env` sem abrir o arquivo:** `python -m scripts.valida_ambiente` (de `backend/`). Carrega as variáveis pelo `app.core.config`, confere formato, região, senhas distintas, conexão das duas roles e postura da Data API, e imprime só OK/FALHOU — nenhum valor, e mensagens de erro redigidas.

## 7. Testes — o que é obrigatório cobrir

Não há meta de cobertura numérica arbitrária. É obrigatório ter teste automatizado para:

- Toda regra de RBAC negada (ex.: `educador` tentando ler cadastro fora do seu ciclo; `coordenacao` tentando ler conteúdo psicossocial).
- Toda operação de escrita que deve gerar entrada em `log_auditoria` — e, para entidades confidenciais, que a entrada **não** contém o conteúdo protegido (RN08); e que campos em `CAMPOS_NUNCA_LOGADOS` (ex.: `senha_hash`) nunca aparecem em `detalhes_json`, de nenhuma entidade.
- Todo caminho "nunca excluir, sempre desativar/desligar" (RN01, RN13) — incluindo a checagem de permissão de banco (`REVOKE DELETE`), não só o comportamento da API.
- Que um usuário revogado é rejeitado no próximo request, mesmo com token ainda não expirado (checagem de `usuario.ativo`).
- Rate limit de login: excede o limite por e-mail e é bloqueado (`429`); excede o limite por IP (com IPs de e-mails diferentes) e é bloqueado — os dois eixos, não só um.
- Os critérios de aceite listados na spec — se um critério não é testável, ele não deveria estar na spec (constituição/`spec.md` template, seção "Critérios de aceite").

## 8. Definition of Ready / Definition of Done

**Ready** (pode começar a implementar):
- `spec.md` existe e foi revisada por quem vai mexer no schema compartilhado.
- Dependências (outras specs/US listadas no backlog) estão prontas, ou a spec justifica explicitamente por que seguir sem elas.
- Perguntas em aberto da spec que bloqueiam a implementação foram respondidas pelo cliente (não pelo time).

**Done**:
- Todos os critérios de aceite da spec têm teste automatizado passando.
- Migration (se houver) revisada por PR, aplicável a partir de um banco limpo.
- CI verde (lint, testes, migration check).
- RBAC verificado no backend para o recurso novo (não só no frontend).
- Auditoria gerada onde a spec exige (RN09/RN14).
- **Se a migration criar uma tabela de entidade "pessoa" (RN01/RN13) ou de conteúdo confidencial (RN08):** os reforços de banco/constante descritos em §1 "Reforço de banco para RN01/RN08/RN13/RN14" foram aplicados e têm teste de regressão — não é opcional, é parte do Done da migration, não um passo à parte.

## 9. Personas

Toda spec usa os papéis definidos em `docs/PERSONAS.md` — não redefina um ator novo dentro de uma spec sem atualizar aquele arquivo primeiro.
