# Deploy do backend financeiro (Render)

Mesmo formato e mesmas decisões do runbook do outro módulo (`../../pessoas/docs/DEPLOY.md`), que tem o comparativo de provedores e o motivo de não ser Google Cloud.

> **Estado em 2026-09-30:** nada publicado. O esqueleto sobe e responde `/saude`, mas **a role de banco deste módulo ainda não existe** (passo 1) e não há rota de domínio.

## 1. ⬜ Criar a role `financeiro_app` no Supabase

O módulo pessoas usa `pessoas_app`; este precisa da sua. **Não reaproveite a `pessoas_app`** — ela tem privilégio no schema errado, e compartilhar credencial entre módulos anula a separação inteira.

No SQL Editor do Supabase, como dono do projeto:

```sql
-- Senha gerada na hora, nunca escrita em arquivo versionado:
--   openssl rand -hex 32
DO $$
BEGIN
    IF NOT EXISTS (SELECT FROM pg_catalog.pg_roles WHERE rolname = 'financeiro_app') THEN
        CREATE ROLE financeiro_app WITH LOGIN PASSWORD '<SENHA>';
    END IF;
END
$$;

-- USAGE, e nada de CREATE: quem cria tabela é a role de migration.
GRANT USAGE ON SCHEMA financeiro TO financeiro_app;

-- Conexão pendurada não pode segurar uma das 60 conexões do plano Free.
ALTER ROLE financeiro_app SET idle_in_transaction_session_timeout = '30s';
```

As tabelas e os `GRANT` de DML vêm depois, dentro da primeira migration deste módulo — igual ao que o outro faz.

**A leitura de `pessoas.projeto` e `pessoas.ciclo`** (a referência cruzada do contrato) é um `GRANT SELECT` que o **módulo pessoas** concede, numa migration dele, para a role que este time indicar. Avise qual é o nome — hoje isso está pendente no `../../CONTRATO-PROJETO-CICLO.md`.

## 2. ⬜ Criar o Web Service

New → Web Service → repositório `praticaemens/Projeto-Gestao-MDCA`.

| Campo | Valor |
|---|---|
| Name | `mdca-financeiro` |
| Language | `Python 3` |
| Branch | `main` |
| **Root Directory** | `financeiro/backend` |
| **Region** | **`Virginia (US East)`** |
| Build Command | `pip install -r requirements.txt` |
| Start Command | `uvicorn app.main:app --host 0.0.0.0 --port $PORT` |
| Health Check Path | `/saude` |
| Instance Type | `Free` |

Se o time trocar para Django, o Start Command vira `gunicorn <projeto>.wsgi:application --bind 0.0.0.0:$PORT` e o `gunicorn` entra no `requirements.txt`.

### Filtro de build — obrigatório

Sem ele, cada push na `main` reconstrói **os dois** serviços e queima em dobro os 500 minutos de pipeline do mês.

Settings → Build & Deploy → Build Filters:

| Campo | Valor |
|---|---|
| Included Paths | `financeiro/backend/**` |
| Ignored Paths | `financeiro/backend/tests/**`, `**/*.md` |

## 3. ⬜ Variáveis de ambiente

| Chave | Valor | Segredo? |
|---|---|---|
| `ENVIRONMENT` | `staging` | não |
| `PYTHON_VERSION` | `3.12.14` | não |
| `CORS_ALLOWED_ORIGINS` | a URL do Cloudflare Pages | não |
| `DATABASE_URL` | a da role `financeiro_app`, Session pooler | **sim** |
| `JWT_SECRET` | **o mesmo valor** do serviço de pessoas | **sim** |

**`DATABASE_URL_MIGRATIONS` não entra.** Migration não roda no servidor de aplicação.

**O `JWT_SECRET` é compartilhado com o serviço de pessoas** — é ele que emite o token e este módulo só valida (`../../CONTRATO-PROJETO-CICLO.md`, ampliação de 2026-10-06). Para copiá-lo sem imprimir na tela, no WSL:

```bash
cd pessoas/backend && grep '^JWT_SECRET=' .env | cut -d= -f2- | tr -d '\n' | clip.exe
```

Consequência aceita: rotacionar a chave exige trocar nos **dois** serviços do Render. Enquanto ela não estiver aqui, a autenticação responde 503 com código `servico_sem_configuracao` e `/saude` continua respondendo.

O padrão do Render para serviço novo é Python **3.14.3**, e as dependências estão pinadas para 3.12 — sem o `PYTHON_VERSION` o build quebra.

**Session pooler, nunca Direct connection:** a Direct do Supabase só resolve em IPv6 e o Render é IPv4. O erro é "Network is unreachable", que não parece problema de conexão.

## 4. ⬜ Conferir

```bash
URL=https://mdca-financeiro.onrender.com
curl -s "$URL/saude"          # {"status":"ok","ambiente":"staging","modulo":"financeiro"}
curl -s "$URL/saude/banco"    # {"banco":"ok","usuario":"financeiro_app"}
```

**`/saude` não toca o banco** (de propósito: se o Supabase piscar, derrubar o serviço junto só piora). Quem testa a conexão é o `/saude/banco`, e ele diz **com que role conectou** — fora de produção —, o que pega "configurei a credencial errada" de relance.

### Quando tudo que toca o banco dá 500

Foi o que aconteceu em 2026-10-06. O sintoma é específico: `/saude` responde, `/auth/eu` sem token dá 401, e qualquer coisa que leia o banco dá 500. Nessa ordem, as causas:

| `/saude/banco` diz | Causa provável |
|---|---|
| `OperationalError` | Rode `python -m scripts.valida_conexao` da sua máquina com a mesma URL: isola Render de Supabase. `DATABASE_URL` errada. No pooler do Supabase o usuário é **`financeiro_app.<project-ref>`**, não `financeiro_app` — sem o sufixo, a autenticação falha. Senha errada dá o mesmo erro |
| `OperationalError` com "Network is unreachable" no log | Está usando a **Direct connection** (`db.<ref>.supabase.co`), que só resolve em IPv6. Tem de ser o **Session pooler** |
| `InsufficientPrivilege` | Falta `GRANT`. Rode `pessoas/backend/scripts/testa_privilegios.py` do lado de pessoas: ele confere a superfície do contrato pelo catálogo |
| `banco: ok` mas com a role errada em `usuario` | A `DATABASE_URL` é de outro módulo. O `config.py` recusa role `pessoas_*`, mas não adivinha as outras |

## O serviço dorme

15 minutos ociosos e ele suspende; volta em 30 a 60 s. **Não resolva com robô de ping** — manter acordado consome as 750 horas do mês e aí ele suspende por cota, até virar o mês.

## Registro

| Data | O quê | Por quem |
|---|---|---|
| 2026-09-30 | Esqueleto do backend e este runbook criados | Paulo |
| ⬜ | Role `financeiro_app` no Supabase | |
| ⬜ | Web Service criado | |
| ⬜ | Primeiro deploy e `/saude` respondendo | |
