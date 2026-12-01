# Módulo Financeiro — Projeto-Gestao-MDCA

Espaço reservado para o módulo financeiro do sistema de gestão da MDCA, desenvolvido por outra equipe. Este repositório é compartilhado com o módulo de gestão de pessoas (`../pessoas/`).

## Antes de começar

1. Leia **[`../CONTRATO-PROJETO-CICLO.md`](../CONTRATO-PROJETO-CICLO.md)** — é a fronteira de dados com o módulo de pessoas (a entidade Projeto/Ciclo, de quem é dona, o que este módulo pode e não pode fazer com ela). Várias perguntas nesse documento precisam de resposta de vocês antes de implementar qualquer leitura de Projeto/Ciclo.
2. Leia **[`../README.md`](../README.md)** — como os dois módulos coexistem no mesmo repositório e no mesmo Postgres (schemas separados: `financeiro` é o de vocês).
3. Leia **[`../CLAUDE.md`](../CLAUDE.md)** — regras que valem para o repositório inteiro (nunca escrever fora do próprio schema, nunca commitar dado real, convenção de branch por módulo).

## Escopo deste módulo (fora do módulo de pessoas)

Prestação de contas e relatórios a financiadores; orçamento, rubricas e remanejo de verba; despesas, notas fiscais e comprovantes; fontes de recurso e conciliação bancária; gestão de editais e propostas. (Ver `../pessoas/CONTEXTO_MDCA.md` §3.2 para a fronteira do lado de pessoas.)

## Stack e convenções

Este módulo é livre para escolher sua própria stack técnica, seu próprio processo de spec e suas próprias convenções de código — não precisa herdar as decisões de `pessoas/` além do que está fixado no contrato (schema Postgres próprio, nunca tocar `pessoas.*` exceto leitura de `pessoas.projeto`/`pessoas.ciclo`, nunca commitar segredo/dado real). Ao decidir a stack, vale seguir o mesmo espírito de `pessoas/docs/PADROES_TECNICOS.md`: documentar as escolhas por escrito antes de codificar, para quem entrar depois no time.

### O que já foi documentado por vocês (E1)

Anotado aqui a partir do documento de entrega **"E1 Prática em Engenharia de Software"** (Bryan Melo, Gabriel Vieira, Guilherme Sanches, Pedro Munhoz), para que o time de pessoas não precise reabrir o PDF a cada dúvida. **Se algo aqui estiver desatualizado, a versão de vocês vence — corrijam este trecho.**

| Camada | Escolha registrada no E1 |
|---|---|
| Frontend | React (SPA); React Native/PWA como possibilidade da 2ª sprint |
| Backend | Python — **Django ou FastAPI, ainda em aberto** |
| Banco | PostgreSQL, mesmo projeto Supabase do módulo de pessoas — região **`us-east-1` (N. Virginia)** |
| Storage | Cloudflare R2 (ou S3), guardando só a URL no banco |
| Auth | Django auth e/ou JWT, RBAC por papel (Diretoria, Tesouraria, Coordenador, Admin) |
| Hospedagem | **Render ou Railway** (free tier) — deploy na **região Virginia**, ao lado do banco (combinado com o time de pessoas em 2026-09-15) |
| Segurança | HTTPS obrigatório; **backups automáticos diários do banco** — ver nota abaixo: o plano Free do Supabase não faz |

Dois pontos que valem atenção dos dois lados:

- **A região importa mais que o provedor.** Cada consulta ao banco paga a distância entre o backend e o Supabase. Com o banco em Virginia, um backend em Oregon, Frankfurt ou Singapura fica lento em toda tela, especialmente relatório com muitas consultas. Render e Railway têm Virginia — escolher essa ao criar o serviço (motivo completo em `../pessoas/docs/PADROES_TECNICOS.md` §1).
- **Hospedagem diferente é esperado, não é problema.** O módulo de pessoas usa Cloudflare Pages + Cloud Run (herdado do guia do professor). O único recurso compartilhado é a instância do Postgres — cada módulo faz o próprio deploy.
- **Correção (2026-09-15): o plano Free do Supabase não faz backup nenhum** — backup diário só existe a partir do Pro (US$ 25/mês por organização, 7 dias de retenção). Os "backups automáticos diários" do E1 não existem hoje. O time de pessoas implantou um backup próprio **só do schema `pessoas`** (`../pessoas/docs/BACKUP.md`: dump diário cifrado, role somente leitura, bucket privado no R2). O schema `financeiro` precisa do de vocês — o mesmo script serve com outro schema e outra role, se quiserem reaproveitar. Outro limite do Free que afeta os dois lados: o projeto **pausa** depois de ~7 dias de pouca atividade.

## Estrutura sugerida (a definir pelo time)

```
financeiro/
├── CONTEXTO_FINANCEIRO.md   # domínio, regras de negócio, stack — equivalente ao CONTEXTO_MDCA.md de pessoas
├── CLAUDE.md
├── specs/
├── docs/
├── backend/
└── frontend/
```

## Estado em 2026-10-27

**O backend do portal financeiro está em `backend/`**, construído a partir das telas que já existem no frontend (`mdca-telas/src/features/financeiro`): painel, lançamentos (com filtros, CSV, comprovante e "desfazer" da exclusão), prestação de contas, contas financeiras por projeto, categorias, acessos e trilha de auditoria. O mapa tela → rota está em **[`docs/API.md`](docs/API.md)**.

- Schema `financeiro`: migration `0001` (categorias, contas, lançamentos, comprovantes, acessos, auditoria imutável por gatilho), com GRANT mínimo para a `financeiro_app` — lançamento e conta sem `DELETE`, trilha só `SELECT`/`INSERT`.
- Autenticação: valida o token emitido por pessoas e confere `ativo` e papéis no banco a cada requisição (`docs/PADROES_TECNICOS.md` §3). Papéis próprios do módulo (`tesouraria`, `diretoria`, `admin`) em `financeiro.acesso_usuario`.
- Projeto continua sendo de pessoas: aqui só se lê `pessoas.projeto` (contrato), sem FK entre schemas.
- Falta, fora do código: pôr o `JWT_SECRET` no Render (`docs/DEPLOY.md` §3), rodar a `0001` no Supabase e publicar o frontend. O portal financeiro de `../mdca-telas` já consome estas rotas; os demais portais de lá seguem com dados de demonstração.

Leia `CLAUDE.md` antes de codificar aqui, e `docs/DEPLOY.md` para publicar.

## Como rodar localmente

**Python 3.12.** As dependências estão pinadas para 3.12 e não instalam no 3.14, que é o padrão de uma WSL nova. O `uv` baixa o interpretador sozinho, sem `sudo`:

```bash
curl -LsSf https://astral.sh/uv/install.sh | sh
export PATH="$HOME/.local/bin:$PATH"          # acrescente ao seu ~/.bashrc

cd financeiro/backend
uv venv --python 3.12
uv pip install -r requirements-dev.txt
```

**Banco local** (o mesmo dos dois módulos, com os schemas `pessoas` e `financeiro` já criados):

```bash
cd ../..            # raiz do repositório
docker compose up -d
# sem Docker:
./infra/postgres-local-sem-docker.sh
eval "$(./infra/postgres-local-sem-docker.sh --somente-env)"
```

**Configuração:** copie `backend/.env.example` para `backend/.env` e preencha. O `.env` nunca vai para o git.

Para o banco local, a role `financeiro_app` já é criada pelo `infra/postgres-init/01-schemas.sql`:

```
DATABASE_URL=<postgresql+psycopg://USUARIO:SENHA@127.0.0.1:54329/mdca>
DATABASE_URL_MIGRATIONS=<postgresql+psycopg://USUARIO:SENHA@127.0.0.1:54329/mdca>
```

O host e a porta acima são os do `docker-compose.yml` da raiz (`127.0.0.1:54329`,
banco `mdca`). `USUARIO` e `SENHA` são os da role `financeiro_app` criada pelo
`01-schemas.sql` — leia lá, ou copie de `backend/.env.example`.

Nenhuma senha é escrita neste arquivo: a trava de `.githooks/pre-commit` recusa
commit com variável de segredo preenchida, e ela está certa mesmo quando a senha
é a do banco local.

Use a `financeiro_app` mesmo em desenvolvimento, não o superusuário local: é o que faz um erro de privilégio aparecer na sua máquina em vez de só em produção.

> ### Nunca copie o `.env` do módulo pessoas
>
> O `JWT_SECRET` está lá e é **o único valor compartilhado** entre os dois módulos — mas o `.env` de pessoas também tem a `DATABASE_URL` da role `pessoas_app` (que **escreve** em criança, família e atendimento) e a `DATABASE_URL_MIGRATIONS`, que é a role **dona de todas as tabelas de `pessoas`**. Nesse serviço, uma falha com essa credencial lê `senha_hash` e altera `log_auditoria`, que a RN14 diz que ninguém pode.
>
> A migration `0007` do módulo pessoas existe justamente para este serviço **não** ter esse poder. Copiar o `.env` entregaria o que ela nega — e por isso o `app/core/config.py` **recusa subir** se a `DATABASE_URL` conectar como qualquer role `pessoas_*`.
>
> Copie **só o `JWT_SECRET`**, variável por variável.

**Conferindo a credencial do banco sem imprimir nada dela:**

```bash
cd financeiro/backend
python -m scripts.valida_conexao
```

Ele lê a `.env` pelo mesmo caminho da aplicação, confere a forma da URL, tenta conectar e diz OK ou FALHOU — nunca o usuário, a senha, o host nem a mensagem da exceção. Serve também para testar a credencial **de produção** da sua máquina: se falhar aqui e no Render, o problema é a credencial ou o pooler; se funcionar aqui e falhar lá, é a variável no painel.

**Conferindo que está de pé:**

```bash
cd financeiro/backend
.venv/bin/alembic upgrade head      # depois do `alembic upgrade head` de pessoas
.venv/bin/pytest -q                  # 67 testes; precisa do banco local migrado
.venv/bin/ruff check app/ tests/
.venv/bin/uvicorn app.main:app --reload --port 8001
curl -s localhost:8001/saude
```

**Dados fictícios** (local/staging; recusa produção e banco que já tem lançamento):

```bash
.venv/bin/python -m scripts.semear_demo --usuario-id <id de pessoas.usuario>
```

Porta **8001** de propósito: o backend de pessoas usa a 8000, e os dois rodam ao mesmo tempo.

### Regressão de acesso da L1 01

Use um PostgreSQL local descartável, com volume separado do ambiente `mdca-fin-l1` do portal. A inicialização do Compose marca o banco como descartável. Em cada backend, configure `DATABASE_URL` com a role de execução do módulo e `DATABASE_URL_MIGRATIONS` com a role dona, ambas apontando para esse mesmo banco de testes. Instale as dependências de `requirements-dev.txt` dos dois módulos e aplique `alembic upgrade head` em `pessoas/backend` e depois em `financeiro/backend`.

Em `financeiro/backend`, com as variáveis do Financeiro exportadas:

```bash
.venv/bin/python -m pytest -q \
  tests/test_cadastros.py::test_admin_de_pessoas_concede_o_primeiro_acesso \
  tests/test_infra.py::test_diretoria_le_mas_nao_lanca
```

Em `pessoas/backend`, com as variáveis de Pessoas exportadas:

```bash
.venv/bin/python -m pytest -q tests/test_auth.py::test_login_devolve_token_e_papeis
```

### Ambiente de aceite do portal para a L1 02

Reaproveite `mdca-fin-l1` com o banco na porta `54329`, Pessoas na `18000` e Financeiro na `18001`. Se os contêineres deste ambiente estiverem parados, inicie `mdca-fin-l1-postgres` e, assim que o banco estiver pronto, `mdca-fin-l1-pessoas-portal` e `mdca-fin-l1-financeiro-portal` com `docker start`.

Se estiver usando o serviço compatível do Podman, aponte o cliente Docker para ele com `export DOCKER_HOST="unix://$XDG_RUNTIME_DIR/podman/podman.sock"`.

```bash
curl -fsS http://127.0.0.1:18000/saude
curl -fsS http://127.0.0.1:18001/saude/banco
```

As duas rotas devem responder `200`. A segunda retorna `banco: ok` e `usuario: financeiro_app`.

Com as [dependências do portal](../mdca-telas/README.md#como-rodar) instaladas, execute a partir da raiz:

```bash
cd mdca-telas
VITE_API_PESSOAS_URL=http://127.0.0.1:18000/api/v1 \
VITE_API_FINANCEIRO_URL=http://127.0.0.1:18001/api/v1 \
  npm run dev -- --host 127.0.0.1 --port 5173 --strictPort
```

Com as dependências já instaladas, se o terminal tiver Node.js e estiver sem `npm`, use `node node_modules/vite/bin/vite.js --host 127.0.0.1 --port 5173 --strictPort` com as mesmas variáveis.

No início da L1 02, abra `http://127.0.0.1:5173` e confirme o login real com as contas fictícias. No ambiente reaproveitado, os identificadores de login seguem `mdca-fin-l1-01-<perfil>@example.org`, com `admin`, `tesouraria`, `diretoria` e `controle`. As senhas estão na configuração privada `financeiro/backend/.env.mdca-fin-l1`. Use a tesouraria para os gastos da L1 02 e preserve esse arquivo e o volume até concluir o aceite.

#### Montar o ambiente se ele ainda não existir

1. Na raiz do repositório, use o Compose para criar um volume dedicado e publicar o banco apenas na interface local:

   ```bash
   docker compose -p mdca-fin-l1 run -d --no-deps --name mdca-fin-l1-postgres \
     --publish 127.0.0.1:54329:5432 postgres
   docker exec mdca-fin-l1-postgres pg_isready -h 127.0.0.1 -U mdca -d mdca
   ```

   Prossiga quando o `pg_isready` indicar que o banco aceita conexões.

2. Configure os dois backends para o banco da porta `54329`. Use `pessoas_app` e `financeiro_app` nas respectivas `DATABASE_URL` e a role dona em `DATABASE_URL_MIGRATIONS`. Defina `ENVIRONMENT=local`, o mesmo `JWT_SECRET` privado e `CORS_ALLOWED_ORIGINS=http://127.0.0.1:5173` nos dois módulos. Com as dependências de cada backend instaladas, execute `.venv/bin/alembic upgrade head` em `pessoas/backend`, depois em `financeiro/backend`. Em cada um, compare `.venv/bin/alembic current` com `.venv/bin/alembic heads`.
3. Em cada diretório de backend, suba a API com `.venv/bin/uvicorn app.main:app --host 127.0.0.1 --port 18000` em Pessoas e `.venv/bin/uvicorn app.main:app --host 127.0.0.1 --port 18001` no Financeiro. Confira as duas rotas de saúde acima.
4. Em `pessoas/backend`, crie o primeiro admin fictício com `.venv/bin/python -m scripts.criar_admin --nome 'L1 01 Fictício - Admin' --email mdca-fin-l1-01-admin@example.org`. Suba o portal com o comando acima e crie os outros três usuários em **Administrativo → Pessoas e acessos**, mantendo o controle sem papel. Use o admin para conceder `tesouraria` e `diretoria` em `PUT /api/v1/acessos/{id}` do Financeiro. Guarde as senhas fictícias na configuração privada.
5. Crie um projeto fictício em **Administrativo → Projetos** e vincule uma conta com `POST /api/v1/contas-financeiras` do Financeiro, informando `nome` e `projetoId`. Confira que o projeto está sem lançamentos, a conta está ativa e com saldo zero e as categorias iniciais da migração estão ativas.

Consulte o [registro de aceite da L1-01 e da L1-02](docs/ACEITE_L1_01_A_02.md) para repetir os cenários e comparar os resultados.
