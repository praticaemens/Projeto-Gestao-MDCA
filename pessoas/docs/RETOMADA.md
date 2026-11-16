# Onde o módulo `pessoas` está — e como retomar

> Revisado em 2026-09-22, no commit `cc06955`. Serve para quem senta noutra máquina, para quem entra agora no time, e para nós mesmos daqui a duas semanas. O "o quê" de cada spec continua em `../specs/`; aqui é o estado, a divisão de trabalho e o passo a passo de ambiente.

## Em duas frases

O **backend** está publicado em staging (Render + Supabase), com login, RBAC e as rotas de leitura das specs 001 e 002; as rotas de escrita existem no código e ainda não foram publicadas. O **frontend** está publicado no Cloudflare Pages, com login, painel, projetos e "Pessoas e acessos" lendo do banco. Os detalhes e as datas de cada entrega estão nas trilhas abaixo; o que vem a seguir é a spec 003 (criança e família).

## Quem está em quê

Preencham a coluna da direita — o resto deste documento é lido por trilha.

| Pessoa | Trilha |
|---|---|
| Carlos Eduardo Alves Pereira Cunha | (a preencher) |
| Eduardo Carlesso Silveira | (a preencher) |
| Elisa Ely de Oliveira Rigott | (a preencher) |
| Henrique Silva Garlet Denardin | (a preencher) |
| Paulo Eduardo Carvalho Mansano | (a preencher) |
| Pedro Augusto Wagner | (a preencher) |

Duas coisas que valem independentemente da divisão:

- **A fronteira entre as trilhas é o contrato de API** (`PADROES_TECNICOS.md` §2): prefixo `/api/v1`, recursos em português no plural, envelope de erro e de paginação, datas em UTC. Mudança nele é PR naquele arquivo, não combinação no grupo — senão as duas pontas divergem em silêncio.
- **Autorização é sempre do backend.** Esconder botão no frontend não é controle de acesso; é conveniência de interface.

---

# Trilha backend

## O que está pronto

| Área | Situação |
|---|---|
| Migrations `0001`–`0006` | Testadas num Postgres 17 local, com ciclo completo `upgrade` → `downgrade base` → `upgrade`, e `alembic check` limpo. |
| Supabase (`us-east-1`) | Em `0006`. Recriado em 2026-09-22 (o projeto anterior foi apagado por engano; nada de real se perdeu). 43/43 no `valida_ambiente`, privilégios OK, inventário limpo, primeiro admin criado. |
| Spec 001 — fundação | `organizacao`, `usuario`, `papel`, `usuario_papel`, `log_auditoria`, `limite_login`, `eixo_atuacao`. |
| Spec 002 — projetos | `projeto`, `ciclo`, `dia_atividade`. Superfície enviada ao time do financeiro em 2026-09-22, aguardando validação. |
| `app/core/security.py` | Normalização de e-mail (ASCII, domínio em punycode), hash e verificação de senha. |
| `app/services/auditoria.py` | `registrar()` — único ponto de escrita em `log_auditoria` (RN09/RN14). |
| `app/services/usuarios.py` | Criar usuário, conceder e revogar papel, revogar acesso, bootstrap do primeiro admin, com a trava que impede o sistema ficar sem admin. |
| `scripts/` | `criar_admin`, `valida_ambiente` (confere o `.env` sem abri-lo), `testa_privilegios`, `inventario_seguranca`. |
| Testes | **174**, incluindo concorrência real entre sessões. Cada proteção foi conferida por mutação: neutralizar a correção faz um teste falhar. |
| Backup | Script, workflow e runbook prontos (`BACKUP.md`) — **desligados** até a configuração manual. |

## O que fazer, em ordem

1. **Ligar o backup** (`BACKUP.md`). É a maior lacuna: o plano Free do Supabase não faz backup nenhum. Falta gerar a chave age, criar o bucket no R2 e pôr os segredos no GitHub.
2. **`HASH_DUMMY`** em `security.py` — mitigação de timing attack no login.
3. **`backend/main.py`** e o middleware de proxy confiável. Sem ele o rate limit por IP é decorativo, porque o IP vem de um header que o cliente forja.
4. **JWT e dependências de autorização** (`app/core/jwt.py`, `app/auth/`) — Fase 3 da spec 001.
5. **Rate limit de login** — Fase 5.
6. **Rotas** — Fase 6. Os serviços já existem; falta expor. **É o item que destrava a trilha frontend.**
7. **Serviços da spec 002** (`app/services/projetos.py`) e suas rotas.
8. **CI** — Fase 7. Hoje nada roda sozinho: `pytest`, `alembic check`, `ruff`, `testa_privilegios` e o grep que impede escrita direta em `log_auditoria` dependem de alguém lembrar.

## Montando o ambiente

**Primeiro comando depois de clonar, antes de qualquer outro:**

```bash
git config core.hooksPath .githooks
```

Isso liga a trava que recusa commit com credencial. O git **não** ativa hooks sozinho ao clonar, então cada pessoa precisa rodar isso uma vez, em cada clone. Sem ela, um `git add -A` distraído leva segredo para o repositório — foi o que aconteceu em 2026-09-22, e o `infra/varre-segredos.sh` existe para achar o que já entrou.

**Python 3.12, e quase nenhuma máquina tem.** As dependências estão pinadas para 3.12 e não instalam no 3.14, que é o padrão de uma WSL nova. O jeito que funcionou aqui — e que não depende de `apt` nem de `sudo` — é o `uv`, que baixa o interpretador sozinho:

```bash
curl -LsSf https://astral.sh/uv/install.sh | sh   # instala o uv em ~/.local/bin
export PATH="$HOME/.local/bin:$PATH"              # e acrescente ao seu ~/.bashrc

cd pessoas/backend
uv venv --python 3.12                             # baixa o 3.12 se não houver
uv pip install -r requirements-dev.txt
```

Se a sua máquina **já tiver** o 3.12 instalado, o caminho tradicional também serve:

```bash
cd pessoas/backend
python3.12 -m venv .venv && .venv/bin/pip install -r requirements-dev.txt
```

Não tente com `python3 -m venv` sem especificar a versão: ele pega o 3.14 e a instalação quebra no `psycopg`/`bcrypt`, com erro de compilação que não menciona versão de Python.

Banco local:

```bash
docker compose up -d              # na raiz do repositório
```

Sem Docker na máquina (comum no WSL):

```bash
./infra/postgres-local-sem-docker.sh
eval "$(./infra/postgres-local-sem-docker.sh --somente-env)"
```

> **Se o seu banco local é anterior a 2026-10-06**, ele não tem a role `financeiro_app` e o `alembic upgrade head` para na migration `0007` — o Postgres só executa os scripts de init na **primeira** criação do volume. Rode o `01-schemas.sql` nele (é idempotente), ou `docker compose down -v` para recriar do zero. A própria migration diz isso quando acontece.

Os dois caminhos rodam o `infra/postgres-init/01-schemas.sql`, que cria os schemas, as roles `pessoas_app` e `pessoas_backup` e **marca o banco como descartável** — a suíte se recusa a rodar (e a apagar dados) em banco sem essa marca.

Depois, `.env`: copie `backend/.env.example` para `backend/.env` e preencha. Ele **não** está no git e nunca deve estar. Para desenvolvimento local os valores do exemplo já servem; para apontar no Supabase, `PADROES_TECNICOS.md` §6 e `RUNBOOK_PROJETO_NOVO.md`.

Conferindo que está tudo de pé:

```bash
cd pessoas/backend
.venv/bin/alembic upgrade head
.venv/bin/pytest -q                       # 242 testes
.venv/bin/python -m scripts.testa_privilegios
.venv/bin/python -m scripts.valida_ambiente
```

A suíte exige `DATABASE_URL` **e** `DATABASE_URL_MIGRATIONS` apontando para o **mesmo** banco local e descartável: ela apaga usuários e auditoria entre os testes.

Primeiro admin, quando for usar de verdade:

```bash
.venv/bin/python -m scripts.criar_admin --nome "Nome Completo" --email pessoa@exemplo.org
```

## Regras que não se negociam aqui

- **Não escreva código sem spec aprovada.** Caso não coberto vira "pergunta em aberto", não suposição (constituição §2 e §9).
- **Schema só muda por migration Alembic revisada em PR.** Migration já aplicada nunca é editada.
- **A API está publicada** (2026-09-30): `https://projeto-gestao-mdca.onrender.com`, em staging, lendo o Supabase. Verificada de fora com login real de conta do seed. O backend do financeiro também: `https://mdca-financeiro.onrender.com` (só o `/saude`, é esqueleto).
- **A API existe** (2026-09-30). `app/main.py` no ar com `GET /saude`, `POST /api/v1/auth/login` e `GET /api/v1/auth/eu`, mais o envelope de erro do `PADROES` §2, CORS restrito, `/docs` desligado em produção e o middleware `UmSaltoDeProxy`. Autorização por papel pronta para as próximas rotas: `Depends(exige_papeis("admin", "coordenacao"))`. **218 testes**, lint limpo, `alembic check` vazio.
- **As rotas das telas existem** (2026-09-30): `GET /usuarios`, `PATCH /usuarios/{id}`, `GET /projetos`, `PATCH /projetos/{id}`, `GET /ciclos`, `GET /eixos-de-atuacao` — todas paginadas no envelope do contrato e com o RBAC das tabelas de permissão das specs 001 e 002. **242 testes.** As quatro telas do frontend passam a mostrar dado de verdade assim que apontarem para o backend.
- **As rotas de escrita da primeira entrega existem** (2026-10-06): criar/editar projeto, abrir/editar/renovar ciclo e reescrever a grade de dias (`PUT /ciclos/{id}/dias`); criar usuário e conceder/revogar papel; `GET`/`PATCH /organizacao` (US-01); `GET /auditoria` (US-03). Todas com RBAC das specs e auditoria na mesma transação. **298 testes.** Detalhe em `specs/001-*/tarefas.md` e `specs/002-*/tarefas.md`.
  - O que ainda **não** existe: as telas do frontend para essas rotas.
- **Hospedagem do backend trocada para o Render** (2026-09-29). O Google Cloud exigiu depósito de R$ 150 para ativar o faturamento, o que derrubou a premissa de camada gratuita. Região `virginia`, do lado do banco. Runbook completo, comparativo das seis opções e o que se perde (o serviço dorme após 15 min ocioso): `DEPLOY.md`. Publicado em 2026-09-30 (ver o item da API acima).
- **Dados fictícios no banco** (2026-09-29): `python -m seeds.dados_ficticios`, de `backend/`. 8 usuários (os quatro papéis, um desativado), 24 projetos, 19 ciclos com renovação encadeada, 25 dias de atividade, tudo auditado. Catálogo em `seeds/dados.py`; é idempotente e *declarativo* — rodar de novo devolve o ambiente ao estado do catálogo, inclusive depois de um `--desativar`. Recusa banco remoto sem `--confirmar-remoto`, recusa `production` sempre, e a senha das contas é sorteada por execução.
- **Toda escrita relevante gera auditoria na mesma transação** — `registrar()` recebe a `Session` do request e ninguém commita dentro de serviço.
- **Nada de dado real de criança em dev ou teste.** Só dados fictícios.
- Em `app/services/usuarios.py`, a trava de admins vem **antes de qualquer lock de linha**. Quebrar essa ordem traz de volta um deadlock que já aconteceu.

---

# Trilha frontend

## O que está pronto

**O esqueleto está no ar** (2026-09-27), com `npm run lint`, `npm test` e `npm run build` os três limpos. Em `frontend/` já existe: Vite + TS + Tailwind configurados, os **tokens da identidade visual MDCA 1.0** transcritos do protótipo do financeiro, roteamento com rota protegida, `Context` de sessão, cliente HTTP com Bearer/envelope de erro/401, a **tela de login** e três testes de exemplo.

Não existe nenhuma tela de domínio, nenhum componente reutilizável e nenhum layout — é o que a trilha vai construir. **Comece por [`GUIA_FRONTEND.md`](./GUIA_FRONTEND.md)**: estrutura de pastas, passo a passo de tela nova com exemplo completo e as regras de segurança do cliente.

Stack decidida (não é para rediscutir sem PR em `PADROES_TECNICOS.md` §1):

| Camada | Escolha |
|---|---|
| Framework | React 19 + TypeScript |
| Build | Vite (saída `dist/`, que é o que o Cloudflare Pages publica) |
| Roteamento | React Router |
| Dados do servidor | TanStack Query |
| Formulários | React Hook Form + Zod |
| Estilo | Tailwind CSS |
| Testes | Vitest + Testing Library |
| Lint e formatação | ESLint + Prettier |
| Estado global | Sem biblioteca dedicada: React Query cobre estado de servidor, `Context` só para sessão |

Estrutura de pastas combinada, para seis pessoas não inventarem seis convenções:

```
frontend/src/
  api/          # cliente HTTP (cliente.ts) + hooks do TanStack Query, um por recurso
  auth/         # sessão, papéis, rota protegida — único estado global
  components/   # reutilizáveis, sem lógica de negócio
  pages/        # uma pasta por tela
  hooks/        # compartilhados, que não são de API
  types/        # tipos espelhando os schemas do backend
  testes/       # setup e helper renderizar()
```

## O que dá para fazer já, sem esperar o backend

As rotas não existem, mas o **contrato delas existe** (`PADROES_TECNICOS.md` §2) e as telas estão descritas nas specs. Dá para começar por:

1. ~~Subir o projeto~~, ~~cliente HTTP~~, ~~tela de login e `Context` de sessão~~ — **feitos**, estão em `frontend/`.
2. **Casca da aplicação**: layout, sidebar/topbar, navegação, estados de carregando, vazio e erro — o erro no formato do envelope (`{ "erro": { "codigo", "mensagem", "detalhes" } }`). Referência visual no protótipo do financeiro; ver `GUIA_FRONTEND.md` §5 para o que pode e o que não pode ser portado dele.
3. **Ligar a tela de login na API de verdade** — ela já chama `POST /api/v1/auth/login` e `GET /api/v1/auth/eu`, que agora existem. Basta apontar `VITE_API_URL` para o backend local (`http://localhost:8000/api/v1`) e entrar com uma conta do seed.
4. **Portar os primitivos** do protótipo (`Button`, `Field`, `Card`, `Tag`, depois `Modal`, `Toast`, e por último o `DataTable`), um por PR, convertidos para TS e sem dado nem regra embutidos.
4. **Telas da spec 001** (usuários e papéis) e **da spec 002** (projetos, ciclos e a grade de dias), contra mock, seguindo os critérios de aceite das specs.
5. **Tipos em `types/`** espelhando o que as specs descrevem, para a integração depois ser troca de mock por chamada real.

## O que não fazer

- **Não crie lista de dados dentro da tela.** O banco de desenvolvimento já tem dados fictícios (ver a trilha backend). Falta um caso para testar? Acrescente em `backend/seeds/dados.py` e rode o seed — não num `const` do componente.
- **Não invente endpoint.** Se a tela precisa de algo que a spec não descreve, isso é pergunta em aberto na spec, não uma rota combinada por fora.
- **Não trate esconder botão como permissão.** A checagem vale no backend; o frontend esconde por conveniência, e a tela precisa lidar com `403` mesmo assim.
- **Não use `DELETE`**: criança, família e pessoal nunca são excluídos (RN01/RN13), projeto também não. Desativar é `PATCH` de status.
- **Não logue dado pessoal** no console nem em serviço de erro — vale a mesma regra do backend (constituição §1).
- **Não guarde o token onde qualquer script leia.** Decidido em 2026-09-27: o token fica **só em memória**, e o ESLint barra `localStorage`/`sessionStorage`. Recarregar a página exige login de novo — é intencional, e muda quando o backend oferecer cookie `httpOnly` de refresh. Ver `frontend/CLAUDE.md`, "Sessão e token".

## Telas que as specs já descrevem

- **Spec 001** — parâmetros da organização (US-01); usuários e papéis, com `admin` criando e `coordenacao` só lendo (US-02); consulta da trilha de auditoria (US-03); revogar acesso, que vale imediatamente (US-04).
- **Spec 002** — projetos e ciclos, com renovação criando ciclo novo no mesmo projeto, e a grade semanal do ciclo. Sem exclusão em nenhuma das duas.

---

# Para as duas trilhas

## Problemas conhecidos

- **O time do financeiro enxerga todo o dado de criança, e isso foi decidido assim.** Em 2026-09-22 optou-se por uma organização e um projeto Supabase só, compartilhado, confiando no time de desenvolvimento (`../../CONTRATO-PROJETO-CICLO.md`). A separação entre os módulos é organizacional, não técnica. Por causa disso, duas coisas viram obrigação: revisar quem entra e sai da organização no Supabase, e decidir sobre cifrar o conteúdo psicossocial **antes** da spec 007.
- **A auditoria garante o "quando", não a existência.** Escrita por SQL direto com a credencial da aplicação (por injeção, por exemplo) muda estado sem deixar rastro.
- **Backup existe no papel e não está ligado.**
- **O projeto Supabase pausa** depois de ~7 dias de pouca atividade, e o aviso vai para o dono do projeto.
- **Transferência internacional de dados (LGPD art. 33):** banco e arquivos ficam nos EUA; precisa de justificativa registrada antes de entrar dado real.
- **Sem política de retenção** definida para backups, contra a promessa de guarda de 20 anos.

## Decisões pendentes do time ou da MDCA

Listadas em `../specs/001-cadastro-usuario-acesso/tarefas.md` e `../specs/002-projetos-e-ciclos/tarefas.md`:

- guardiões da chave privada de backup e retenção no R2;
- quem tem escrita e administração no repositório (equivale a acesso de leitura ao banco);
- trigger de auditoria no banco;
- empate entre conceder e revogar papel (hoje vence quem commita por último);
- da spec 002: dois ciclos no mesmo ano? nome de projeto único? desativação exige data e motivo? qual é o terceiro tipo de projeto?
- do financeiro: aceite do `eixo_atuacao_id` e o nome da role de leitura deles.

## Leituras, em ordem, para quem entra agora

1. `../CONTEXTO_MDCA.md` — domínio e regras de negócio (RN01–RN14).
2. `../specs/000-constituicao.md` — o que não muda.
3. A spec da sua trilha: `../specs/001-cadastro-usuario-acesso/` e `../specs/002-projetos-e-ciclos/` (`spec.md`, depois `plano.md`, depois `tarefas.md`).
4. `PADROES_TECNICOS.md` — stack, contrato de API, convenções, variáveis de ambiente, Definition of Done.
5. Só quando for mexer em infraestrutura: `RUNBOOK_PROJETO_NOVO.md`, `RUNBOOK_ROTACAO.md`, `BACKUP.md`.
