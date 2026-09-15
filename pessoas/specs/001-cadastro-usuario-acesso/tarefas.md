# 001 — Tarefas: Fundação, Usuários, RBAC e Auditoria

> Decomposição executável de `plano.md`. Cada tarefa referencia a seção do plano que a justifica — se uma tarefa parecer arbitrária, é porque a explicação está lá, não aqui. Ordem importa: as fases são sequenciais; dentro de uma fase, os itens podem ser paralelizados entre pessoas da equipe.

## Fase -1 — Pré-requisito manual, fora de código (bloqueia tudo abaixo)

- [x] **Criar os dois schemas** (feito via script administrativo contra o Supabase, equivalente a rodar no SQL Editor):
  ```sql
  CREATE SCHEMA IF NOT EXISTS pessoas;
  CREATE SCHEMA IF NOT EXISTS financeiro;
  ```
- [x] **Criar a role `pessoas_app`** com senha gerada aleatoriamente (nunca impressa em chat/commit):
  ```sql
  CREATE ROLE pessoas_app WITH LOGIN PASSWORD '<gerada, guardada só no .env local>';
  GRANT USAGE ON SCHEMA pessoas TO pessoas_app;
  ```
  **Correção importante (a versão anterior desta tarefa dava `GRANT CREATE` a `pessoas_app` — errado, contradizia `plano.md` §5, que assume "quem roda a migration precisa de privilégio maior que `pessoas_app`"):** `pessoas_app` **nunca** ganha `CREATE` no schema. Ela só lê/escreve linhas (`SELECT`/`INSERT`/`UPDATE`/`DELETE` — concedidos pela migration, Fase 2), nunca cria/altera tabela. Migration roda como a role admin do projeto (dona dos objetos), não como `pessoas_app`. Essa separação é a própria proteção de RN01/RN14: se `pessoas_app` pudesse criar/alterar schema, ela também poderia recriar os privilégios que a migration revogou dela mesma.
- [x] Duas variáveis de conexão, não uma (`docs/PADROES_TECNICOS.md` §6):
  - `DATABASE_URL` — role `pessoas_app`. É o que o backend usa em runtime.
  - `DATABASE_URL_MIGRATIONS` — role admin do projeto (dona das tabelas). Só o Alembic usa, só na hora de rodar migration. Nunca vira variável lida pelo `main.py` da aplicação.
- [x] `pessoas/backend/.env` tem as duas, fora do commit (`.gitignore` cobre `.env`; corrigido nesta fase para não bloquear mais `infra/**/*.sql` também — ver nota no `.gitignore`).
- [x] Descoberta ao longo do caminho, **não estava prevista**: a "Direct connection" do Supabase resolve só em IPv6 — usar o "Session pooler" (IPv4). Documentado em `docs/PADROES_TECNICOS.md` §6.
- [x] **Projeto Supabase recriado em `us-east-1` (N. Virginia)** em 2026-09-15, substituindo o de `us-west-2` (decisão de região em `docs/PADROES_TECNICOS.md` §1). Refeito: `infra/supabase-provisionamento.sql` no SQL Editor, `alembic upgrade head` (0001→0003), `alembic check` vazio. Validado sem abrir o `.env`: `python -m scripts.valida_ambiente` e `python -m scripts.testa_privilegios`, tudo OK.
  - [ ] Apagar o projeto antigo em `us-west-2` — sem dado real, mas as credenciais dele continuam válidas enquanto existir.
  - [ ] Apagar do SQL Editor do projeto novo o snippet que contém a senha da `pessoas_app`.
  - [ ] Conferir no dashboard do projeto novo que `pessoas` está fora de *Exposed schemas* (Settings → API) — a checagem HTTP do PostgREST não foi refeita.

## Fase 0 — Esqueleto do backend (sem lógica de negócio ainda)

Ver `docs/PADROES_TECNICOS.md` §1 para a stack; nada aqui é decisão nova, é só fazer existir.

- [x] Ambiente local com **Python 3.12** em `backend/.venv`, criado com `uv venv --python 3.12` — a máquina só tinha 3.14, onde os pins não instalam (`docs/PADROES_TECNICOS.md` §1).
- [x] `backend/requirements.txt` + `backend/requirements-dev.txt` (FastAPI, SQLAlchemy 2.x, Alembic, `pydantic-settings`, `passlib[bcrypt]`, `pyjwt`, `psycopg[binary]`, `pytest`, `pytest-asyncio`, `httpx`, `ruff`).
- [x] `backend/app/core/config.py` — `Settings(BaseSettings)` lendo `DATABASE_URL`, `DATABASE_URL_MIGRATIONS`, `JWT_SECRET`, `JWT_EXPIRES_MINUTES`, `CORS_ALLOWED_ORIGINS`, `ENVIRONMENT`. Nenhum `os.environ` direto em outro arquivo.
- [x] `backend/app/core/db.py`:
  - `MetaData` com o `naming_convention` fixado em `plano.md` §1 — **antes** da primeira migration.
  - `engine = create_engine(settings.database_url, pool_pre_ping=True)`.
  - `get_db()` — dependency do FastAPI que abre uma `Session` por requisição e fecha ao fim. **Esta é a peça que faz a atomicidade de `plano.md` §5 funcionar de verdade** — toda rota de escrita usa esta mesma dependency, nunca abre `Session` própria.
- [x] `backend/alembic.ini` + `backend/migrations/env.py`: `version_table_schema="pessoas"`, `target_metadata` apontando para os models (Fase 1), `include_schemas=True`. Usa `settings.migrations_database_url` (não `database_url`) — ver correção da Fase -1.
- [x] `backend/.env.example` (sem valor real) espelhando as variáveis de `PADROES_TECNICOS.md` §6, incluindo `DATABASE_URL_MIGRATIONS`.
- [ ] `backend/main.py` mínimo: instancia FastAPI, CORS restrito a `CORS_ALLOWED_ORIGINS`, inclui os routers da Fase 6. `/docs`/`/redoc` condicionados a `ENVIRONMENT != "production"` (constituição §7, `PADROES_TECNICOS.md` §2). **Ainda não feito** — não bloqueava iniciar o banco, fica para quando a Fase 3+ começar.
- [ ] Configurar `ProxyHeadersMiddleware` (ou equivalente do Uvicorn/Starlette) confiando em **exatamente um salto** — pré-requisito para o rate limit por IP da Fase 5 não ser decorativo (`plano.md` §4). **Ainda não feito**, mesmo motivo acima.

## Fase 1 — Models SQLAlchemy (espelham `plano.md` §2, sem desviar um campo)

- [x] `backend/app/models/eixo_atuacao.py`, `organizacao.py`, `papel.py`, `usuario.py`, `log_auditoria.py`, `limite_login.py` — um arquivo por tabela, `schema="pessoas"` herdado do `Base`/`metadata` central.
- [x] Tabelas de junção (`organizacao_eixo`, `usuario_papel`) — `Table()` explícita; `usuario_papel` inclui `concedido_em`.
- [x] Constraint `uq_organizacao_singleton`/`ck_organizacao_singleton` e `uq_usuario_email UNIQUE (lower(trim(email)))` como `CheckConstraint`/`Index` com `text()`.
- [x] `usuario_id` de `LogAuditoria` **nullable** (§2.7).
- [x] Revisado: nenhum model define `ON DELETE CASCADE` em FK para `usuario`/`organizacao`.

## Fase 2 — Migration `0001` (o coração desta spec — revisão de PR redobrada)

- [ ] Gerar via `alembic revision --autogenerate` a partir dos models da Fase 1, depois **revisar manualmente** contra o DDL literal de `plano.md` §2 — autogenerate erra tipo de índice de expressão e `CHECK` com frequência.
- [ ] Ordem de criação dentro da migration (`plano.md` §6): `eixo_atuacao` → `organizacao` → `organizacao_eixo` → `papel` → `usuario` → `usuario_papel` → `log_auditoria` → `limite_login`.
- [ ] Seeds **na mesma migration** (`op.execute` ou `op.bulk_insert`):
  - `eixo_atuacao`: `educacao`, `nutricao`, `apoio_psicossocial`.
  - `papel`: `admin`, `coordenacao`, `educador`, `psicologo` — nesta ordem ou qualquer uma, mas as 4 linhas, nem uma a mais (constituição §10, lista fechada).
  - `organizacao`: uma linha com `singleton=true` e valores mínimos (nome da MDCA) — US-01 edita depois via `UPDATE`, a migration não deixa a tabela vazia.
- [x] Migration roda com `DATABASE_URL_MIGRATIONS` (role admin, dona das tabelas) — `pessoas_app` não tem `CREATE`, então não é ela quem cria as tabelas (correção feita nesta fase, ver Fase -1).
- [x] Antes das exceções de RN01/RN14, conceder a `pessoas_app` o DML básico que ela precisa em tudo que a migration acabou de criar — sem isso ela não teria nem `SELECT` nas tabelas comuns:
  ```sql
  ALTER DEFAULT PRIVILEGES IN SCHEMA pessoas GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO pessoas_app;
  ALTER DEFAULT PRIVILEGES IN SCHEMA pessoas GRANT USAGE, SELECT ON SEQUENCES TO pessoas_app;
  GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA pessoas TO pessoas_app;
  GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA pessoas TO pessoas_app;
  ```
  (`ALTER DEFAULT PRIVILEGES` cobre tabelas de migrations *futuras* criadas pela mesma role admin; o `GRANT ... ALL TABLES` cobre as que esta migration acabou de criar, que já existiam antes do `ALTER DEFAULT PRIVILEGES` valer.)
- [x] `REVOKE DELETE ON pessoas.usuario FROM pessoas_app;` (§2.5) — **por cima** do `GRANT` amplo acima, na mesma migration.
- [x] `REVOKE UPDATE, DELETE ON pessoas.log_auditoria FROM pessoas_app;` (§5) — idem; `INSERT`/`SELECT` já vieram do `GRANT` amplo.
- [x] `downgrade()` completo: reverte `ALTER DEFAULT PRIVILEGES` e os `GRANT`s de exceção **antes** de dropar as tabelas (ordem inversa da criação).
- [x] Rodado `alembic upgrade head` contra o Supabase (Session pooler). Sem Docker neste ambiente, não deu para testar local primeiro.
- [x] **`downgrade()` exercitado de verdade** (revisão adversarial): ciclo completo `downgrade base` → tabelas somem (sobra só `alembic_version`) → `upgrade head` → tudo recriado, seeds no lugar, e as 7 asserções de permissão passando de novo.
  > Correção de uma afirmação errada que estava aqui antes: eu havia escrito que "a migration já roda a segunda vez sem erro (idempotência do `CREATE SCHEMA IF NOT EXISTS`)". Isso não fazia sentido — rodar `alembic upgrade head` de novo é um no-op, porque o Alembic lê `alembic_version`, vê `0001` e não executa o corpo. Nada tinha sido testado. Os seeds, aliás, **não** são idempotentes (violariam as UNIQUE) — o que é aceitável, já que nunca são reexecutados.
- [x] **Verificação pós-migration**, feita programaticamente em vez de manual no SQL Editor: conectado como `pessoas_app`, confirmado que `INSERT`/`SELECT`/`UPDATE` funcionam em tabela comum, e que `DELETE` em `usuario` e `UPDATE`/`DELETE` em `log_auditoria` falham com `InsufficientPrivilege`.
- [x] **Teste decisivo do modelo de privilégio**: como `pessoas_app`, tentar `GRANT DELETE ON pessoas.usuario TO pessoas_app` (auto-concessão). O Postgres não levanta erro — emite *warning* e não concede nada, porque a role não é dona da tabela e não tem `GRANT OPTION`. Confirmado pelo catálogo: `has_table_privilege` continua `false`. É isto que torna verdadeira a afirmação do `plano.md` §5, e é o motivo de a separação em duas roles (Fase -1) ser load-bearing e não burocracia.
- [x] Migrations `0002` e `0003`, geradas pela revisão adversarial: default de privilégio invertido (sem `DELETE`), `alembic_version` e `papel` fechados para a role de runtime, e renomeação das CHECK constraints com prefixo duplicado.
- [x] `alembic check` e `alembic revision --autogenerate` retornam vazio — prova mecânica de que os models e o DDL escrito à mão descrevem o mesmo schema.

## Fase 3 — Segurança fundacional (antes de qualquer rota existir)

Esta fase é onde a maior parte da revisão adversarial do `plano.md` vira código de verdade — trate como a fase que mais precisa de revisão em PR, não a que passa mais rápido.

- [ ] `backend/app/core/security.py`:
  - `hash_senha()`/`verificar_senha()` via `passlib[bcrypt]`.
  - `normalizar_email(email: str) -> str` — **função única**, chamada em cadastro **e** login: `unicodedata.normalize("NFC", email).strip().lower()` (`plano.md` §2.5). Nenhum outro lugar do código reimplementa essa normalização.
  - `HASH_DUMMY` — um hash bcrypt pré-computado uma vez (mesmo `rounds` configurado para hashes reais), usado quando o e-mail não existe no login, para igualar o tempo de resposta (`plano.md` §4, mitigação de timing attack).
- [ ] `backend/app/core/jwt.py`: emitir token com só `sub` (usuario id) e `exp` (`JWT_EXPIRES_MINUTES`) — **não** incluir papéis no payload (`plano.md` §4). Validar assinatura/expiração.
- [ ] `backend/app/auth/dependencies.py`:
  - `get_usuario_atual()`: decodifica token → `SELECT usuario.ativo, papel.codigo ... JOIN usuario_papel/papel WHERE usuario.id = sub` — busca papéis **do banco a cada request**, nunca do token. 401 se `ativo=false` ou usuário não existe.
  - `requer_papel(*codigos)`: 403 se a interseção entre papéis do usuário e `codigos` for vazia — semântica de **união** (`plano.md` §2.6): usuário com `coordenacao`+`psicologo` passa em qualquer checagem que aceite um dos dois.
- [ ] Teste: usuário com `ativo=false` é rejeitado **no request seguinte à revogação**, mesmo com token ainda dentro da validade (critério de aceite de US-04, `spec.md`).
- [ ] Teste: dois papéis se somam (união), não se anulam nem exigem "papel principal".

## Fase 4 — Serviço de auditoria (`backend/app/services/auditoria.py`)

Implementa `plano.md` §5 tal como está escrito lá — esta seção do plano já é praticamente pseudo-código, o trabalho aqui é não desviar dela, não redesenhar.

- [ ] `ENTIDADE_ATENDIMENTO_CONTEUDO = "atendimento_conteudo"` e `ENTIDADES_CONFIDENCIAIS = {ENTIDADE_ATENDIMENTO_CONTEUDO}` — a constante existe **já nesta spec**, mesmo a tabela só chegando na spec 007 (evita a spec 007 precisar "lembrar" de criar o mecanismo, só de usar o que já existe).
- [ ] `CAMPOS_NUNCA_LOGADOS = {"senha_hash"}`.
- [ ] `registrar(db: Session, usuario_id: int | None, acao: str, entidade: str, entidade_id: int, detalhes: dict | None = None) -> None`:
  - normaliza `entidade` (`strip().lower()`) antes de qualquer checagem;
  - se `entidade` em `ENTIDADES_CONFIDENCIAIS` → `detalhes = None`, sem exceção;
  - senão, filtra `detalhes` removendo chaves em `CAMPOS_NUNCA_LOGADOS`;
  - `db.add(LogAuditoria(...))` — **usa a `db` recebida como parâmetro, nunca abre sessão própria, nunca chama `db.commit()`** (quem chama decide o commit único — é isso que garante a atomicidade de `plano.md` §5).
- [ ] **Teste obrigatório** (`PADROES_TECNICOS.md` §7): chamar `registrar()` com `entidade="atendimento_conteudo"` e `detalhes={"conteudo": "x"}` → linha gravada tem `detalhes_json IS NULL`.
- [ ] **Teste obrigatório**: chamar `registrar()` com `entidade="usuario"` e `detalhes={"senha_hash": "abc", "nome": "x"}` → linha gravada tem `senha_hash` ausente de `detalhes_json`, `nome` presente.
- [ ] **Checagem de CI** (`plano.md` §5): passo de lint/grep que falha se existir `INSERT INTO.*log_auditoria` ou `insert(LogAuditoria` fora de `services/auditoria.py`. Adicionar ao workflow de CI (Fase 6).

## Fase 5 — Rate limit de login (`backend/app/services/rate_limit.py`)

- [ ] `verificar_e_incrementar(db, email_normalizado, ip) -> None` (levanta `429` se estourar):
  - calcula `janela_inicio` = início do bloco fixo de 10 min corrente;
  - `chave_email = "email:" + sha256(email_normalizado).hexdigest()`; `chave_ip = "ip:" + ip`;
  - para cada chave: `INSERT ... ON CONFLICT (chave, janela_inicio) DO UPDATE SET contador = limite_login.contador + 1 RETURNING contador` (`plano.md` §2.8 — **não** implementar como `SELECT COUNT` seguido de `INSERT`, é exatamente o bug que a 2ª rodada de revisão encontrou e corrigiu);
  - limites via `Settings` (proposta inicial: 6/e-mail, 30/IP — `plano.md` §4), configuráveis sem migration;
  - poda oportunista: a cada chamada, também `DELETE FROM limite_login WHERE janela_inicio < now() - interval '1 day'`.
- [ ] Endpoint de login chama isto **antes** de verificar a senha — se estourar, `429` sem calcular hash.
- [ ] **Teste**: 10 tentativas falhas para o mesmo e-mail em sequência → a partir da 7ª (limite 6), `429`.
- [ ] **Teste**: tentativas para e-mails diferentes do mesmo IP acumulam no limite de IP, não resetam por e-mail ser diferente.
- [ ] Confirmar (Fase 0) que o `ip` usado aqui vem do middleware de proxy confiável, não de um header lido cru.

## Fase 6 — Rotas

- [ ] **Bootstrap do primeiro `admin` — bloqueio real, não previsto por nenhum documento até agora (achado em revisão adversarial).** Hoje o sistema é impossível de inicializar pela própria superfície: `POST /usuarios` exige papel `admin`; papel vem de `usuario_papel`; para ter papel é preciso logar; para logar é preciso existir em `usuario` — e a migration `0001` cria os 4 papéis e **zero usuários**. Sem resolver isso, ninguém entra no sistema depois do deploy.

  Decidir e implementar **antes** das outras rotas desta fase. Caminho recomendado: um comando de CLI (`python -m app.cli criar_admin --email ...`) que roda com a credencial de migration, pede a senha interativamente (nunca por argumento, que fica no histórico do shell), cria o usuário com papel `admin` e registra em `log_auditoria` com `usuario_id = NULL` (é exatamente o caso de "ação de sistema, sem operador humano" que `plano.md` §2.7 deixou o campo nullable para acomodar). **Não** fazer isso como migration com senha embutida — o arquivo é versionado.
- [ ] Definir onde `usuario.email` é gravado normalizado ou cru, e travar a decisão. Hoje `plano.md` §2.5 define `normalizar_email()` e o índice `UNIQUE (lower(trim(email)))`, mas nenhum dos dois diz o que a **coluna** guarda. Se guardar o valor cru e o login fizer `WHERE email = normalizar_email(entrada)`, quem se cadastrou como `Ana@mdca.org` nunca mais loga — e não há constraint que sinalize. Além disso, `trim()` do Postgres remove só espaço ASCII, enquanto o `.strip()` do Python remove tab, newline e NBSP: as duas normalizações não são equivalentes, então o índice **não** é a "garantia de última linha" que o plano afirma ser. Resolver com um `CHECK (email = lower(btrim(email)))` (barato agora, com a tabela vazia) ou alinhando explicitamente as duas definições.
- [ ] `POST /api/v1/auth/login` — rate limit (Fase 5) → busca usuário por `normalizar_email()` → se não existe, roda `verificar_senha(senha, HASH_DUMMY)` mesmo assim (timing attack) → mensagem genérica em qualquer falha → emite JWT.
- [ ] `GET /api/v1/organizacao`, `PATCH /api/v1/organizacao` (US-01) — `PATCH` só `admin` (`requer_papel("admin")`), `GET` qualquer papel autenticado.
- [ ] `POST /api/v1/usuarios`, `GET /api/v1/usuarios` (US-02) — só `admin` cria; `admin`+`coordenacao` listam.
- [ ] `POST /api/v1/usuarios/{id}/papeis` e `DELETE /api/v1/usuarios/{id}/papeis/{codigo}` (contrato fixado em `plano.md` §2.6 — **não** um `PATCH` com array completo). Serviço `conceder_papel`/`revogar_papel` em `backend/app/services/usuarios.py`, com `ON CONFLICT DO NOTHING` na concessão, chamando `registrar(entidade="usuario_papel", entidade_id=usuario_id, detalhes={"papel_codigo": ..., "operacao": ...})` na mesma transação.
- [ ] `PATCH /api/v1/usuarios/{id}` para `ativo=false` (revogação, US-04) — só `admin`.
- [ ] `GET /api/v1/auditoria` (US-03) — só `admin`/`coordenacao`, paginado (`PADROES_TECNICOS.md` §2).
- [ ] Toda rota de escrita acima chama `registrar()` **na mesma `Session`** injetada por `get_db` (Fase 0) — checklist de code review, não só teste automatizado.

## Fase 7 — CI

- [ ] Workflow: `ruff check`, `pytest`, `alembic upgrade head` contra banco limpo (efêmero, não o Supabase), `alembic check`, checagem de grep da Fase 4. Ver `PADROES_TECNICOS.md` §5 para a ordem por valor.
- [ ] O banco efêmero do CI precisa ter os schemas **e a role `pessoas_app`** criados antes do `upgrade head` — a migration `0001` faz `GRANT ... TO pessoas_app` e falha com `role does not exist` num Postgres cru. Reaproveitar `infra/postgres-init/01-schemas.sql` (o `CLAUDE.md` da raiz proíbe criar um `docker-compose.yml` próprio no módulo).
- [ ] Teste de regressão de permissão (`plano.md` §5): conectar como `pessoas_app` contra o banco de teste e verificar que falham por permissão: `DELETE` em `usuario`, `UPDATE`/`DELETE` em `log_auditoria`, `INSERT`/`UPDATE` em `papel`, e qualquer escrita em `alembic_version`. **Melhor que a lista fixa** (que só reprova pelas tabelas que alguém lembrou de escrever nela): enumerar `information_schema.role_table_grants` e falhar se qualquer tabela do schema fora de um allowlist explícito tiver `DELETE` para `pessoas_app`.
- [ ] Todos os critérios de aceite de `spec.md` mapeados 1:1 para um teste — se um não tiver teste correspondente ao final desta fase, a spec não está `Done` (`PADROES_TECNICOS.md` §8).

## Fora de escopo desta decomposição

- Papel do Administrativo/RH (EP-13), sucessão de acesso de psicólogo, período de inatividade configurável — ver `plano.md` §7/§8, seguem em aberto.
- Gerador de dados fictícios (US-40) — Fase 0b do plano de execução geral (`CONTEXTO_MDCA.md` §14), não bloqueia esta spec.
