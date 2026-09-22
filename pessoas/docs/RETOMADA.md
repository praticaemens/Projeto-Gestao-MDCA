# Onde o módulo `pessoas` está — e como retomar

> Escrito em 2026-09-17, para quem senta noutra máquina (ou para nós mesmos daqui a duas semanas). Estado do código: commit `f4d9c3c`. O "o quê" continua em `../specs/001-cadastro-usuario-acesso/tarefas.md`; aqui é o resumo de situação e o passo a passo de ambiente.

## Em uma frase

A fundação do banco (organização, usuários, papéis, auditoria, rate limit) está criada e testada — e é recriada inteira por `alembic upgrade head`, que é o que recoloca o ambiente de pé depois de o projeto ter sido apagado; a camada de serviços de usuário e o comando que cria o primeiro admin existem e têm teste; **não existe nenhuma rota HTTP ainda**, nem CI, nem frontend.

## O que está pronto

| Área | Situação |
|---|---|
| Migrations `0001`–`0005` | Escritas e testadas num Postgres 17 local, com ciclo completo `upgrade` → `downgrade base` → `upgrade`. `alembic check` limpo. |
| Supabase (`us-east-1`) | **Recriado em 2026-09-22** pelo `RUNBOOK_PROJETO_NOVO.md` (o projeto anterior foi apagado por engano; nenhum dado real se perdeu). Está em `0005`, com 43/43 checagens, privilégios OK, inventário limpo e o primeiro admin criado. |
| `app/core/security.py` | Normalização de e-mail (ASCII + domínio em punycode), hash e verificação de senha. |
| `app/services/auditoria.py` | `registrar()` — único ponto de escrita em `log_auditoria` (RN09/RN14). |
| `app/services/usuarios.py` | Criar usuário, conceder/revogar papel, revogar acesso, bootstrap do primeiro admin, com a trava que impede o sistema ficar sem admin. |
| `scripts/criar_admin.py` | Cria o primeiro admin (o sistema não tinha como ser inicializado). |
| `scripts/valida_ambiente.py` | Confere `.env` e banco **sem abrir o arquivo**. |
| `scripts/inventario_seguranca.py` | Inventário de segurança do banco (quem loga, quem herda o quê, o que alcança o schema). Só leitura. |
| `scripts/testa_privilegios.py` | Regressão do modelo de privilégio, com regras de catálogo que valem para tabelas futuras. |
| Testes | **160**, incluindo concorrência real entre sessões. Cada guarda foi conferida por mutação. |
| Backup | Script, workflow e runbook prontos (`BACKUP.md`) — **desligados** até a configuração manual. |

## O que falta, em ordem

1. **Backup** (`BACKUP.md`): é a maior lacuna agora que o ambiente está de pé. O plano Free do Supabase não faz backup nenhum, e falta gerar a chave age, criar o bucket no R2 e pôr os segredos no GitHub.
2. **`HASH_DUMMY`** em `security.py` (mitigação de timing attack no login).
3. **`backend/main.py`** e o middleware de proxy confiável (sem ele o rate limit por IP é decorativo).
4. **JWT e dependências de autorização** (`app/core/jwt.py`, `app/auth/`) — Fase 3.
5. **Rate limit de login** — Fase 5.
6. **Rotas** — Fase 6. Os serviços já existem; falta expor.
7. **CI** — Fase 7. Hoje nada roda sozinho: `pytest`, `alembic check`, `ruff`, `testa_privilegios` e o grep de escrita em `log_auditoria` dependem de alguém lembrar.
8. **Frontend** — não começou.

## Problemas conhecidos (que não são tarefa nossa sozinhos)

- **O time do financeiro enxerga todo o dado de criança, e isso foi decidido assim.** Em 2026-09-22 o time optou por uma organização e um projeto Supabase só, compartilhado, confiando no time de desenvolvimento (`../../CONTRATO-PROJETO-CICLO.md`). A separação entre os módulos passa a ser organizacional, não técnica. Duas coisas viram obrigação por causa disso: revisar quem entra e sai da organização no Supabase, e decidir sobre cifrar o conteúdo psicossocial **antes** da spec 007.
- **A auditoria garante o "quando", não a existência.** Escrita por SQL direto com a credencial da aplicação (por exemplo, por injeção) muda estado sem deixar rastro. Fechar isso seria um trigger de auditoria no banco — decisão em aberto.
- **Backup existe no papel e não está ligado:** falta chave, bucket, segredos e o primeiro teste de restauração.
- **O projeto Supabase pausa** depois de ~7 dias de pouca atividade, e o aviso vai para o dono do projeto.
- **Transferência internacional de dados (LGPD art. 33):** banco e arquivos ficam nos EUA. Precisa de justificativa registrada antes de entrar dado real.
- **Sem política de retenção definida** para os backups, contra a promessa de guarda de 20 anos.

## Decisões que dependem do time ou da MDCA

Todas estão listadas em `../specs/001-cadastro-usuario-acesso/tarefas.md`:

- isolamento do financeiro (uma organização por time?);
- trigger de auditoria no banco;
- guardiões da chave privada de backup e retenção no R2;
- quem tem escrita e administração no repositório (equivale a acesso de leitura ao banco);
- empate entre conceder e revogar papel (hoje vence quem commita por último);
- e-mail: parte local ficou restrita a ASCII, e `maria.silva@` e `maria+tag@` são contas distintas da mesma caixa postal.

## Retomando noutra máquina

### 1. Dependências

```bash
cd pessoas/backend
python3.12 -m venv .venv          # 3.12 mesmo: os pins não instalam no 3.14
.venv/bin/pip install -r requirements-dev.txt
```

### 2. Banco local

```bash
docker compose up -d              # na raiz do repositório
```

Sem Docker na máquina (comum no WSL), use a alternativa:

```bash
./infra/postgres-local-sem-docker.sh          # sobe um Postgres 17 descartável
eval "$(./infra/postgres-local-sem-docker.sh --somente-env)"
```

O `infra/postgres-init/01-schemas.sql` cria os schemas, as roles `pessoas_app` e `pessoas_backup` e **marca o banco como descartável** — a suíte de testes se recusa a rodar (e a apagar dados) em banco sem essa marca.

### 3. `.env`

Copie `backend/.env.example` para `backend/.env` e preencha. Ele **não** está no git, e nunca deve estar. Para desenvolvimento local, os valores do exemplo já servem. Para apontar no Supabase, ver `PADROES_TECNICOS.md` §6 (Session pooler, `sslmode=require`, uma senha por role).

### 4. Conferir que está tudo de pé

```bash
cd pessoas/backend
.venv/bin/alembic upgrade head
.venv/bin/pytest -q tests                 # 160 testes
.venv/bin/python -m scripts.testa_privilegios
.venv/bin/python -m scripts.valida_ambiente
```

A suíte exige `DATABASE_URL` **e** `DATABASE_URL_MIGRATIONS` apontando para o **mesmo** banco local e descartável — ela apaga usuários e auditoria entre os testes.

### 5. Criar o primeiro admin (quando for usar de verdade)

```bash
cd pessoas/backend
.venv/bin/python -m scripts.criar_admin --nome "Nome Completo" --email pessoa@exemplo.org
```

Pede a senha no terminal, recusa se já houver admin ativo, e registra na auditoria como ação de sistema.

## Leituras, em ordem, para quem pegar isto do zero

1. `../CONTEXTO_MDCA.md` — domínio e regras de negócio (RN01–RN14).
2. `../specs/000-constituicao.md` — o que não muda.
3. `../specs/001-cadastro-usuario-acesso/` — `spec.md`, depois `plano.md`, depois `tarefas.md`.
4. `PADROES_TECNICOS.md` — stack, convenções, variáveis de ambiente, Definition of Done.
5. `BACKUP.md` — só quando for ligar o backup.
