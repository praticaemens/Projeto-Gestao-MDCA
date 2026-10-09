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
- [x] `backend/app/core/config.py` — `Settings(BaseSettings)` lendo `DATABASE_URL`, `DATABASE_URL_MIGRATIONS`, `JWT_SECRET`, `JWT_EXPIRES_MINUTES`, `CORS_ALLOWED_ORIGINS`, `ENVIRONMENT`, `DB_POOL_SIZE`/`DB_MAX_OVERFLOW` (pool pequeno, `docs/PADROES_TECNICOS.md` §6). Nenhum `os.environ` direto em outro arquivo, fora do interruptor que a suíte de testes usa para não herdar o `.env`.
- [x] `backend/app/core/db.py`:
  - `MetaData` com o `naming_convention` fixado em `plano.md` §1 — **antes** da primeira migration.
  - `engine = create_engine(settings.database_url, pool_pre_ping=True, hide_parameters=True, pool_size=..., max_overflow=...)` — `hide_parameters` porque a mensagem de erro do SQLAlchemy carrega os parâmetros do comando (inclusive `senha_hash`) para o log.
  - `get_db()` — dependency do FastAPI que abre uma `Session` por requisição e fecha ao fim. **Esta é a peça que faz a atomicidade de `plano.md` §5 funcionar de verdade** — toda rota de escrita usa esta mesma dependency, nunca abre `Session` própria.
- [x] `backend/alembic.ini` + `backend/migrations/env.py`: `version_table_schema="pessoas"`, `target_metadata` apontando para os models (Fase 1), `include_schemas=True`. Usa `settings.migrations_database_url` (não `database_url`) — ver correção da Fase -1.
- [x] `backend/.env.example` (sem valor real) espelhando as variáveis de `PADROES_TECNICOS.md` §6, incluindo `DATABASE_URL_MIGRATIONS`.
- [x] `backend/main.py` mínimo: instancia FastAPI, CORS restrito a `CORS_ALLOWED_ORIGINS`, inclui os routers da Fase 6. `/docs`/`/redoc` condicionados a `ENVIRONMENT != "production"` (constituição §7, `PADROES_TECNICOS.md` §2). **Ainda não feito** — não bloqueava iniciar o banco, fica para quando a Fase 3+ começar. **Feito em 2026-09-30**, como `backend/app/main.py` (o pacote é `app/`, e o `Procfile`/start command aponta para `app.main:app`).
- [x] Configurar `ProxyHeadersMiddleware` (ou equivalente do Uvicorn/Starlette) confiando em **exatamente um salto** — pré-requisito para o rate limit por IP da Fase 5 não ser decorativo (`plano.md` §4). **Ainda não feito**, mesmo motivo acima. **Feito em 2026-09-30** como `app/main.py::UmSaltoDeProxy`, escrito à mão em vez de usar o do Uvicorn: a implementação padrão lê o **primeiro** elemento de `X-Forwarded-For`, que é exatamente o que o cliente forja. O nosso lê o **último**, que é o único que o proxy escreveu. Coberto por `tests/test_main.py`, inclusive o teste que prova que forjar o cabeçalho não dá balde novo de rate limit.

## Fase 1 — Models SQLAlchemy (espelham `plano.md` §2, sem desviar um campo)

- [x] `backend/app/models/eixo_atuacao.py`, `organizacao.py`, `papel.py`, `usuario.py`, `log_auditoria.py`, `limite_login.py` — um arquivo por tabela, `schema="pessoas"` herdado do `Base`/`metadata` central.
- [x] Tabelas de junção (`organizacao_eixo`, `usuario_papel`) — `Table()` explícita; `usuario_papel` inclui `concedido_em`.
- [x] Constraint `uq_organizacao_singleton`/`ck_organizacao_singleton` como `CheckConstraint`/`UniqueConstraint`. ~~`uq_usuario_email UNIQUE (lower(trim(email)))` como `Index` com `text()`~~ — trocado na migration 0004 por `UNIQUE (email)` + `CHECK ck_usuario_email_normalizado` (`plano.md` §2.5); com isso sumiu também a exceção de índice de expressão do `migrations/env.py`.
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
- [x] Migration `0004` (2026-09-15, achados da validação contra o banco real e de duas rodadas adversariais — `plano.md` §2.5 e §2.9): e-mail **ASCII** normalizado garantido por `CHECK` + `UNIQUE (email)`; privilégio por coluna em `log_auditoria`, `usuario`, `usuario_papel`, `organizacao` e `eixo_atuacao` para o "quando" não ser forjável; `USAGE` das sequências revogado; `atualizado_em` por trigger. Testada num Postgres 17 local com dono **sem** superusuário (como no Supabase): `upgrade` → `downgrade 0003` → `upgrade`, `alembic check` vazio, 130 testes e `scripts/testa_privilegios.py` verdes.
- [x] **Ambiente do Supabase recriado em 2026-09-22** (`docs/RUNBOOK_PROJETO_NOVO.md`): projeto novo em `us-east-1`, provisionamento, 5 migrations, 43/43 em `valida_ambiente`, `testa_privilegios` verde, inventário limpo e o primeiro admin criado pelo CLI. Substitui os itens antigos de aplicar `0004` e depois `0005`.

## Fase 3 — Segurança fundacional (antes de qualquer rota existir)

Esta fase é onde a maior parte da revisão adversarial do `plano.md` vira código de verdade — trate como a fase que mais precisa de revisão em PR, não a que passa mais rápido.

- [x] `backend/app/core/security.py` (2026-09-15): `hash_senha()`/`verificar_senha()` via `passlib[bcrypt]`; `normalizar_email()` — **função única**, NFC → `strip()` → `lower()` → NFC (`plano.md` §2.5, revisão da 0004); `validar_email()`; `validar_senha_nova()` (12 caracteres a 72 bytes, `plano.md` §4). Testes em `tests/test_security.py`.
- [x] `security.py` — `HASH_DUMMY` — um hash bcrypt pré-computado uma vez (mesmo `rounds` configurado para hashes reais), usado quando o e-mail não existe no login, para igualar o tempo de resposta (`plano.md` §4, mitigação de timing attack). **Feito em 2026-09-30.**
- [x] `backend/app/core/jwt.py`: emitir token com só `sub` (usuario id) e `exp` (`JWT_EXPIRES_MINUTES`) — **não** incluir papéis no payload (`plano.md` §4). Validar assinatura/expiração. **Feito em 2026-09-30**, em `app/auth/jwt.py` e não em `core/`: `core/` guarda o transversal (config, primitivas de senha) e o token só faz sentido ao lado das dependências que o consomem. `ler_token()` nunca levanta — token velho é fluxo normal, não excepcional — e fixa `algorithms=[HS256]`, senão a biblioteca aceitaria o algoritmo declarado dentro do próprio token.
- [x] `backend/app/auth/dependencies.py`: **Feito em 2026-09-30**: `obter_usuario_atual` faz uma consulta só (usuário + papéis via `LEFT JOIN`) e `exige_papeis(*codigos)` devolve 403 no envelope do projeto.
  - `get_usuario_atual()`: decodifica token → `SELECT usuario.ativo, papel.codigo ... JOIN usuario_papel/papel WHERE usuario.id = sub` — busca papéis **do banco a cada request**, nunca do token. 401 se `ativo=false` ou usuário não existe.
  - `requer_papel(*codigos)`: 403 se a interseção entre papéis do usuário e `codigos` for vazia — semântica de **união** (`plano.md` §2.6): usuário com `coordenacao`+`psicologo` passa em qualquer checagem que aceite um dos dois.
- [x] Teste: usuário com `ativo=false` é rejeitado **no request seguinte à revogação**, mesmo com token ainda dentro da validade (critério de aceite de US-04, `spec.md`). **Feito** — `tests/test_auth.py::test_revogar_acesso_vale_no_proximo_request_mesmo_com_token_valido`. Verificado por mutação: desligar a checagem de `ativo` na dependência derruba esse teste.
- [x] Teste: dois papéis se somam (união), não se anulam nem exigem "papel principal". **Feito** — a união vem do `set` na dependência; `test_trocar_papel_vale_no_proximo_request` cobre a troca, e o seed tem um usuário com dois papéis.

## Fase 4 — Serviço de auditoria (`backend/app/services/auditoria.py`)

Implementa `plano.md` §5 tal como está escrito lá — esta seção do plano já é praticamente pseudo-código, o trabalho aqui é não desviar dela, não redesenhar.

- [x] `ENTIDADE_ATENDIMENTO_CONTEUDO = "atendimento_conteudo"` e `ENTIDADES_CONFIDENCIAIS = {ENTIDADE_ATENDIMENTO_CONTEUDO}` — a constante existe **já nesta spec**, mesmo a tabela só chegando na spec 007 (evita a spec 007 precisar "lembrar" de criar o mecanismo, só de usar o que já existe).
- [x] `CAMPOS_NUNCA_LOGADOS` — filtro recursivo por **fragmento** de nome de campo (`senha`, `password`, `token`, `segredo`, `secret`), não só `senha_hash`: um diff `{"antes": {...}, "depois": {...}}` não esconde o campo um nível abaixo, e uma rota futura de troca de senha não grava a senha em claro.
- [x] `registrar(db: Session, usuario_id: int | None, acao: str, entidade: str, entidade_id: int, detalhes: dict | None = None) -> None`:
  - normaliza `entidade` (`strip().lower()`) antes de qualquer checagem;
  - se `entidade` em `ENTIDADES_CONFIDENCIAIS` → `detalhes = None`, sem exceção;
  - senão, filtra `detalhes` removendo chaves em `CAMPOS_NUNCA_LOGADOS`;
  - `db.add(LogAuditoria(...))` — **usa a `db` recebida como parâmetro, nunca abre sessão própria, nunca chama `db.commit()`** (quem chama decide o commit único — é isso que garante a atomicidade de `plano.md` §5).
- [x] **Teste obrigatório** (`PADROES_TECNICOS.md` §7): chamar `registrar()` com `entidade="atendimento_conteudo"` e `detalhes={"conteudo": "x"}` → linha gravada tem `detalhes_json IS NULL`.
- [x] **Teste obrigatório**: chamar `registrar()` com `entidade="usuario"` e `detalhes={"senha_hash": "abc", "nome": "x"}` → linha gravada tem `senha_hash` ausente de `detalhes_json`, `nome` presente.
- [ ] **Checagem de CI** (`plano.md` §5): passo de lint/grep que falha se existir `INSERT INTO.*log_auditoria` ou `insert(LogAuditoria` fora de `services/auditoria.py`. Adicionar ao workflow de CI (Fase 6).

## Fase 5 — Rate limit de login (`backend/app/services/rate_limit.py`)

- [x] `verificar_e_incrementar(db, email_normalizado, ip) -> None` (levanta `429` se estourar): **Feito em 2026-09-30** como `app/services/rate_limit.py::dentro_do_limite`, que devolve `bool` em vez de levantar — quem traduz para 429 é a rota, para o serviço não conhecer HTTP. **Commita por conta própria**, de propósito: se a contagem voltasse atrás junto com o rollback da tentativa falha, o limite nunca contaria nada (`tests/test_auth.py::test_rate_limit_sobrevive_ao_rollback_da_tentativa`).
  - calcula `janela_inicio` = início do bloco fixo de 10 min corrente;
  - `chave_email = "email:" + sha256(email_normalizado).hexdigest()`; `chave_ip = "ip:" + ip`;
  - para cada chave: `INSERT ... ON CONFLICT (chave, janela_inicio) DO UPDATE SET contador = limite_login.contador + 1 RETURNING contador` (`plano.md` §2.8 — **não** implementar como `SELECT COUNT` seguido de `INSERT`, é exatamente o bug que a 2ª rodada de revisão encontrou e corrigiu);
  - limites via `Settings` (proposta inicial: 6/e-mail, 30/IP — `plano.md` §4), configuráveis sem migration;
  - poda oportunista: a cada chamada, também `DELETE FROM limite_login WHERE janela_inicio < now() - interval '1 day'`.
- [x] Endpoint de login chama isto **antes** de verificar a senha — se estourar, `429` sem calcular hash. **Feito** — e os dois contadores sempre incrementam, mesmo com um já estourado, senão varrer e-mails sairia de graça depois de queimar o primeiro.
- [x] **Teste**: 10 tentativas falhas para o mesmo e-mail em sequência → a partir da 7ª (limite 6), `429`. **Feito** — `test_rate_limit_por_email`, com o limite reduzido no teste. Cobre também que a senha **certa** continua bloqueada: o teto é da tentativa, não do resultado.
- [x] **Teste**: tentativas para e-mails diferentes do mesmo IP acumulam no limite de IP, não resetam por e-mail ser diferente. **Feito** — `test_rate_limit_por_ip_pega_varredura_de_emails` e `test_limite_de_email_estourado_nao_libera_o_de_ip`.
- [x] Confirmar (Fase 0) que o `ip` usado aqui vem do middleware de proxy confiável, não de um header lido cru. **Confirmado**: o `ip` sai de `request.client.host`, que o `UmSaltoDeProxy` reescreve a partir do último salto.

## Fase 6 — Rotas

**Rotas de autenticação entregues em 2026-09-30** (`app/routers/auth.py`, montado em `/api/v1`):

- [x] `POST /api/v1/auth/login` — corpo JSON `{email, senha}`, resposta `{token, usuario:{id,nome,email,papeis}}`. Ordem dos passos fixada pelo `plano.md` §4: normaliza o e-mail → incrementa o rate limit e para em 429 **antes** de qualquer bcrypt → só então busca o usuário e confere a senha, contra `HASH_DUMMY` quando o e-mail não existe. Senha errada, e-mail inexistente e conta desativada devolvem **corpo idêntico** (testado comparando as respostas, não só o status).
- [x] `GET /api/v1/auth/eu` — quem está logado; 401 tanto para token expirado quanto para acesso revogado.
- [x] Envelope único de erro (`PADROES_TECNICOS.md` §2) em `app/main.py::registrar_tratadores_de_erro`, inclusive para 404/405 e erro inesperado. O handler de validação **não** devolve o campo `input` do Pydantic — no login isso seria a senha em texto puro (`tests/test_auth.py::test_erro_de_validacao_nunca_devolve_a_senha`).
- [x] `GET /saude` para o health check do Render. Não toca no banco de propósito.
- [x] `GET /api/v1/usuarios` (US-02, leitura) e `PATCH /api/v1/usuarios/{id}` (US-04, revogar/devolver acesso) — **feitos em 2026-09-30**. Leitura é `admin` + `coordenacao`; escrita é só `admin`, exatamente como a tabela de permissões desta spec. `UltimoAdminAtivo` vira **409** com código `ultimo_admin_ativo` (não 403: não é falta de permissão, é estado que não pode existir), e `OperacaoConcorrente` faz `rollback()` antes de responder, porque nessa altura a transação já está abortada.
- [x] `GET /api/v1/auditoria` (US-03) — **feito em 2026-10-06**, `admin` + `coordenacao`, filtros `entidade`, `entidade_id`, `usuario_id`, `desde`, `ate`. Devolve `detalhes` com antes/depois e **sempre `null` para entidade confidencial**, mesmo que algo tenha sido gravado por fora do `registrar()`. Só `GET`: os outros verbos dão 405.
- [x] Parâmetros da organização (US-01) — **feito em 2026-10-06**: `GET /api/v1/organizacao` (todos) e `PATCH /api/v1/organizacao` (só `admin`), com `eixoIds` substituindo o conjunto de eixos e uma auditoria só.
- [x] Criação de usuário e concessão/revogação de papel por rota (US-02, parte de escrita) — **feito em 2026-10-06**: `POST /api/v1/usuarios` (usuário + papéis numa transação só), `POST /api/v1/usuarios/{id}/papeis` e `DELETE /api/v1/usuarios/{id}/papeis/{codigo}`, no contrato do `plano.md` §2.6.

### O restante da Fase 6

- [x] **Bootstrap do primeiro `admin` — bloqueio real, não previsto por nenhum documento até agora (achado em revisão adversarial).** Hoje o sistema é impossível de inicializar pela própria superfície: `POST /usuarios` exige papel `admin`; papel vem de `usuario_papel`; para ter papel é preciso logar; para logar é preciso existir em `usuario` — e a migration `0001` cria os 4 papéis e **zero usuários**. Sem resolver isso, ninguém entra no sistema depois do deploy.

  Decidir e implementar **antes** das outras rotas desta fase. **Feito em 2026-09-15** (`plano.md` §4): `python -m scripts.criar_admin --nome ... --email ...`, que roda com a credencial da `pessoas_app` (a de migration não é necessária: a role de runtime já insere nas três tabelas), recusa se já houver admin ativo, pede a senha interativamente (nunca por argumento, que fica no histórico do shell), cria o usuário com papel `admin` e registra em `log_auditoria` com `usuario_id = NULL` (é exatamente o caso de "ação de sistema, sem operador humano" que `plano.md` §2.7 deixou o campo nullable para acomodar). **Não** fazer isso como migration com senha embutida — o arquivo é versionado.
- [x] **Decidido em 2026-09-15:** a coluna guarda a forma normalizada; `CHECK` + `UNIQUE (email)` na migration 0004 (`plano.md` §2.5). Texto original do item, mantido como histórico: definir onde `usuario.email` é gravado normalizado ou cru, e travar a decisão. Hoje `plano.md` §2.5 define `normalizar_email()` e o índice `UNIQUE (lower(trim(email)))`, mas nenhum dos dois diz o que a **coluna** guarda. Se guardar o valor cru e o login fizer `WHERE email = normalizar_email(entrada)`, quem se cadastrou como `Ana@mdca.org` nunca mais loga — e não há constraint que sinalize. Além disso, `trim()` do Postgres remove só espaço ASCII, enquanto o `.strip()` do Python remove tab, newline e NBSP: as duas normalizações não são equivalentes, então o índice **não** é a "garantia de última linha" que o plano afirma ser. Resolver com um `CHECK (email = lower(btrim(email)))` (barato agora, com a tabela vazia) ou alinhando explicitamente as duas definições.
- [ ] `POST /api/v1/auth/login` — rate limit (Fase 5) → busca usuário por `normalizar_email()` → se não existe, roda `verificar_senha(senha, HASH_DUMMY)` mesmo assim (timing attack) → mensagem genérica em qualquer falha → emite JWT.
- [ ] `GET /api/v1/organizacao`, `PATCH /api/v1/organizacao` (US-01) — `PATCH` só `admin` (`requer_papel("admin")`), `GET` qualquer papel autenticado.
- [ ] `POST /api/v1/usuarios`, `GET /api/v1/usuarios` (US-02) — só `admin` cria; `admin`+`coordenacao` listam.
- [ ] `POST /api/v1/usuarios/{id}/papeis` e `DELETE /api/v1/usuarios/{id}/papeis/{codigo}` (contrato fixado em `plano.md` §2.6 — **não** um `PATCH` com array completo). Serviço `conceder_papel`/`revogar_papel` em `backend/app/services/usuarios.py`, com `ON CONFLICT DO NOTHING` na concessão, chamando `registrar(entidade="usuario_papel", entidade_id=usuario_id, detalhes={"papel_codigo": ..., "operacao": ...})` na mesma transação. **Serviços prontos em 2026-09-15 (`app/services/usuarios.py`, com testes); faltam as rotas.**
- [x] **Trava do último admin ativo** (2026-09-15, `plano.md` §4): `revogar_papel("admin")` e `definir_ativo(False)` recusam deixar o sistema sem admin ativo, serializados por `pg_advisory_xact_lock`. Teste de concorrência em `tests/test_usuarios.py`.
- [ ] `PATCH /api/v1/usuarios/{id}` para `ativo=false` (revogação, US-04) — só `admin`.
- [ ] `GET /api/v1/auditoria` (US-03) — só `admin`/`coordenacao`, paginado (`PADROES_TECNICOS.md` §2).
- [ ] Toda rota de escrita acima chama `registrar()` **na mesma `Session`** injetada por `get_db` (Fase 0) — checklist de code review, não só teste automatizado.

## Correções da revisão adversarial de 2026-09-15 (5 revisores)

- [x] Guarda-corpo da suíte reescrito: `tests/conftest.py` decidia "banco local" por substring e aceitava, entre outras, `@db.<ref>.supabase.co` e `?hostaddr=<ip remoto>`. Agora é host exato, recusa `host=`/`hostaddr=`/`service=` e as variáveis `PGHOST*`, e o próprio servidor precisa responder que está em loopback antes do primeiro `TRUNCATE`. Teste novo: `tests/test_conftest_guarda.py`.
- [x] Revogação de acesso que se perdia numa corrida com reativação (`definir_ativo` lia antes de escrever); trava do último admin com `lock_timeout`, recusa de `AUTOCOMMIT`, filtro de auditoria por fragmento (`senha`, `token`, …), nome longo barrado antes do banco, senha com byte nulo/surrogate recusada, `verificar_senha` que nunca levanta.
- [x] E-mail passou a ser ASCII com domínio em punycode (`plano.md` §2.5): a revisão criou 84 contas visualmente idênticas com caracteres invisíveis, e domínio em largura cheia/IDN virava conta nova.
- [x] Backup: chaves age versionadas (`infra/backup/destinatarios-age.txt`), senha fora da URL (inclusive o parâmetro `password=`), TLS imposto por `PGSSLMODE` (e `sslmode=` recusado na URL), destino conferido pelo servidor, `sha256` no log, cópia mensal, issue automática quando falha, `actions/checkout` pinado por SHA, e o procedimento de desastre corrigido (o anterior restaurava zero tabela).
- [x] 2ª rodada adversarial (3 revisores) corrigida: SAVEPOINT de `criar_usuario` trocado por `INSERT ... ON CONFLICT` (o savepoint deixava a sessão inutilizável), ordem de aquisição de travas fixada (havia deadlock 40P01 real, e o bootstrap podia criar admin sem autor com o sistema já tendo admin), teto de espera também no `FOR UPDATE`, `hash_senha` respeitando o limite do bcrypt, CHECK de e-mail apertado, regra de catálogo invertida (pegava só `now()`/identity; agora qualquer default), checagem de views escrivíveis, guarda-corpo exigindo mesmo banco nas duas URLs e marca de descartável, e `pessoas_backup` com limite de conexão e de transação ociosa (o `BACKUP.md` afirmava isso sem existir).
- [x] 3ª rodada adversarial (2 revisores) corrigida: o deadlock **não** estava eliminado (`conceder_papel` pegava lock de linha por chave estrangeira sem passar pela trava) e uma revogação de papel se perdia contra uma concessão simultânea; a marca de banco descartável era comparada por substring, então um comentário dizendo "NÃO é descartável" passava; `PGSSLMODE` podia ser rebaixado pelo ambiente e o dump sairia em claro; a regra de catálogo não via `DEFAULT` herdado de `DOMAIN`; a checagem de trigger aceitava trigger desabilitado ou de outra finalidade; views em outros schemas não eram vistas; `?dbname=`/`?user=` na URL burlavam o guarda-corpo e o validador do `Settings`.
- [x] 160 testes, incluindo um para cada guarda que os revisores conseguiram neutralizar sem nenhum teste falhar — e cada um conferido por mutação (neutralizar a correção faz o teste falhar).
- [ ] **Decisão de negócio:** numa concessão e numa revogação simultâneas do mesmo papel, quem vence? Hoje vence quem commita por último (`plano.md` §4).
- [ ] **Decisão de negócio:** trigger de auditoria no banco para `usuario_papel`/`usuario`, de modo que escrita por SQL direto (ex.: injeção) também deixe rastro. Hoje a 0004 garante o *quando*, não a *existência* do registro.
- [ ] Conferir o teto de conexões no deploy (`docs/PADROES_TECNICOS.md` §6). No Render gratuito é uma instância por serviço, logo 5 conexões — o `--max-instances=3` do Cloud Run deixou de existir com a troca de provedor em 2026-09-29. Ainda não existe deploy.

## Fase 7 — CI

- [ ] Workflow: `ruff check`, `pytest`, `alembic upgrade head` contra banco limpo (efêmero, não o Supabase), `alembic check`, checagem de grep da Fase 4. Ver `PADROES_TECNICOS.md` §5 para a ordem por valor.
- [ ] O banco efêmero do CI precisa ter os schemas **e a role `pessoas_app`** criados antes do `upgrade head` — a migration `0001` faz `GRANT ... TO pessoas_app` e falha com `role does not exist` num Postgres cru. Reaproveitar `infra/postgres-init/01-schemas.sql` (o `CLAUDE.md` da raiz proíbe criar um `docker-compose.yml` próprio no módulo).
- [x] Teste de regressão de permissão — `scripts/testa_privilegios.py`, também rodado pelo `pytest` (`tests/test_privilegios.py`). Inclui as regras guiadas por catálogo (coluna de id/carimbo não escrevível, trigger presente, CHECK presente, `pessoas_backup` sem escrita), que valem para as tabelas das próximas specs sem ninguém precisar lembrar.
- [ ] O banco efêmero do CI precisa da role `pessoas_backup` também (migration 0005), e das duas URLs (`DATABASE_URL` e `DATABASE_URL_MIGRATIONS`) apontando para ele — o `conftest.py` recusa rodar sem as duas.
- [ ] Todos os critérios de aceite de `spec.md` mapeados 1:1 para um teste — se um não tiver teste correspondente ao final desta fase, a spec não está `Done` (`PADROES_TECNICOS.md` §8).

## Operação — backup (plano B, decidido em 2026-09-15)

O plano Free do Supabase não faz backup nenhum. Desenho e passo a passo em `docs/BACKUP.md`.

- [x] `infra/backup/backup_pessoas.sh` (dump cifrado com age antes de tocar o disco) e `infra/backup/testa_restauracao_pessoas.sh`, testados localmente de ponta a ponta.
- [x] `.github/workflows/pessoas-backup.yml` — desligado até `PESSOAS_BACKUP_ATIVO=true`.
- [ ] **Pergunta para a MDCA/time:** quem guarda a chave privada age? (Recomendação técnica: mais de uma pessoa, e uma cópia com a ONG antes da entrega — mas quem são essas pessoas não é decisão do time técnico.)
- [ ] **Decisão:** por quantos dias os backups diários ficam no R2 (sugestão: 35 dias no diário, 12 meses no mensal), e se o bucket terá trava de retenção.
- [ ] **Decisão:** quem tem permissão de escrita/administração no repositório — isso equivale a acesso de leitura ao banco (`docs/BACKUP.md`).
- [x] **Decidido em 2026-09-22:** um projeto Supabase só, compartilhado com o financeiro (aceite formal, saída (c) do `../../CONTRATO-PROJETO-CICLO.md`). Some o bloqueio "não colocar dado real até decidir"; entram duas obrigações novas: revisar periodicamente quem tem acesso à organização no Supabase, e decidir sobre cifrar o conteúdo psicossocial antes da spec 007.
- [x] **Rotação de credenciais de 2026-09-22** (vazamento) — resolvida por tabela rasa: o projeto foi recriado do zero com segredos novos (`docs/RUNBOOK_PROJETO_NOVO.md`). O runbook de rotação (`docs/RUNBOOK_ROTACAO.md`) continua valendo para a próxima vez, quando não houver projeto novo no meio.
- [x] Conferido em 2026-09-22 que só os schemas necessários estão expostos (**Settings → Data API**).
- [ ] Passar ao time do financeiro o novo endereço do projeto e a senha do banco — o projeto anterior foi apagado, então o schema `financeiro` deles também precisa ser recriado.
- [ ] Bucket privado no R2, token restrito ao bucket, regra de expiração; segredos e variáveis no GitHub; primeira execução manual.
- [ ] Primeiro teste de restauração, registrado em `docs/BACKUP.md`.

## Fora de escopo desta decomposição

- Papel do Administrativo/RH (EP-13), sucessão de acesso de psicólogo, período de inatividade configurável — ver `plano.md` §7/§8, seguem em aberto.
- Gerador de dados fictícios (US-40) — Fase 0b do plano de execução geral (`CONTEXTO_MDCA.md` §14), não bloqueia esta spec.
