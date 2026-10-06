# Instruções para agentes de codificação neste módulo (financeiro)

Monorepo com dois módulos independentes: `pessoas/` e `financeiro/` (aqui). Se você chegou da raiz, releia o `CLAUDE.md` de lá primeiro.

> **Este esqueleto foi escrito em 2026-09-30 por quem mantém o módulo `pessoas`**, para o módulo financeiro ter a mesma forma e não precisar reinventar infraestrutura. O domínio — lançamento, rubrica, prestação de contas — é **inteiramente deste time**, e não há nada dele aqui. A stack foi fechada em **FastAPI** em 2026-10-02 (`docs/PADROES_TECNICOS.md` §1).

## Regra de fronteira com o módulo pessoas

- **Nunca crie ou altere tabela fora do schema `financeiro`.** É por isso que `app/core/db.py` fixa `MetaData(schema="financeiro")` e `migrations/env.py` filtra o autogenerate por esse schema. **Não remova esse filtro:** sem ele o Alembic lê os schemas `pessoas`, `auth`, `storage` e `vault` como "tabelas removidas" e gera `drop_table` para cada uma — 35 drops, verificado pelo outro time. Rodar isso destrói o projeto Supabase inteiro, dos dois módulos.
- **`pessoas.projeto` e `pessoas.ciclo` são leitura, e só.** É a única referência cruzada permitida, descrita em [`../CONTRATO-PROJETO-CICLO.md`](../CONTRATO-PROJETO-CICLO.md). Qualquer outra tabela de `pessoas` está fora.
- **Nunca modele dado de criança, família, matrícula ou atendimento aqui.** Isso é do módulo pessoas, inclusive por LGPD: quanto menos lugares tocam dado de criança, melhor.

## Regras inegociáveis (valem para o repositório inteiro)

- **Nunca commite `.env`, credencial ou dado real.** O `.gitignore` da raiz cobre `.env`; não contorne.
- **Nunca logue dado pessoal** (nome, e-mail, documento) em log de aplicação. A mensagem de erro do SQLAlchemy carrega os parâmetros do comando — por isso `create_engine(..., hide_parameters=True)` em `app/core/db.py`.
- **Nenhum endpoint sem autenticação.** Hoje a autenticação deste módulo **não está ligada** e existe só o `/saude`; antes da primeira rota de domínio, resolva a decisão em `docs/PADROES_TECNICOS.md`, seção "Como este módulo autentica".
- **Schema só muda por migration Alembic versionada, revisada em PR.** Nunca editar migration já aplicada; correção vira migration nova.
- **Migration não roda no servidor de aplicação.** `DATABASE_URL_MIGRATIONS` nunca vai para o Render: é a role dona das tabelas.

## Onde estão as coisas

- `backend/app/core/` — `config.py` (um `Settings` só, nunca `os.environ` espalhado) e `db.py` (sessão, `Base`, schema).
- `backend/app/{models,schemas,routers,services}/` — vazios, esperando o domínio deste time.
- `backend/migrations/` — Alembic já escopado ao schema `financeiro`, sem nenhuma migration ainda.
- `backend/tests/` — 6 testes do esqueleto, incluindo um que falha se alguém trocar o schema do `MetaData`.
- `docs/PADROES_TECNICOS.md` — stack, contrato de API compartilhado com o frontend, e as decisões em aberto.
- `docs/DEPLOY.md` — Render, e o SQL da role de banco deste módulo.

## O que copiar do módulo pessoas, e o que não

O módulo `pessoas` já resolveu, com revisão adversarial, coisas que valem para os dois: envelope de erro, middleware de proxy de um salto, pool pequeno, separação de roles de banco. **Copiar essas decisões é bom** — estão replicadas aqui e com o motivo escrito.

O que **não** se copia: o modelo de dados, as regras de negócio (RN01–RN14 são do domínio de pessoas) e as personas. O financeiro tem os seus, e eles precisam de spec própria antes de virar código.
