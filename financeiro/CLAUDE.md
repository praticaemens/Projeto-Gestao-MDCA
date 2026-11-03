# Instruções para agentes de codificação neste módulo (financeiro)

Monorepo com dois módulos independentes: `pessoas/` e `financeiro/` (aqui). Se você chegou da raiz, releia o `CLAUDE.md` de lá primeiro.

> Backend do portal financeiro em FastAPI (`docs/PADROES_TECNICOS.md` §1), construído a partir das telas de `mdca-telas/src/features/financeiro`. O mapa tela → rota está em `docs/API.md` — **mudou o formato de uma resposta, atualize lá e avise o frontend**.

## Regra de fronteira com o módulo pessoas

- **Nunca crie ou altere tabela fora do schema `financeiro`.** É por isso que `app/core/db.py` fixa `MetaData(schema="financeiro")` e `migrations/env.py` filtra o autogenerate por esse schema. **Não remova esse filtro:** sem ele o Alembic lê os schemas `pessoas`, `auth`, `storage` e `vault` como "tabelas removidas" e gera `drop_table` para cada uma — 35 drops, verificado pelo outro time. Rodar isso destrói o projeto Supabase inteiro, dos dois módulos.
- **`pessoas.projeto` e `pessoas.ciclo` são leitura, e só.** É a única referência cruzada permitida, descrita em [`../CONTRATO-PROJETO-CICLO.md`](../CONTRATO-PROJETO-CICLO.md). Qualquer outra tabela de `pessoas` está fora.
- **Nunca modele dado de criança, família, matrícula ou atendimento aqui.** Isso é do módulo pessoas, inclusive por LGPD: quanto menos lugares tocam dado de criança, melhor.

## Regras inegociáveis (valem para o repositório inteiro)

- **Nunca commite `.env`, credencial ou dado real.** O `.gitignore` da raiz cobre `.env`; não contorne.
- **Nunca logue dado pessoal** (nome, e-mail, documento) em log de aplicação. A mensagem de erro do SQLAlchemy carrega os parâmetros do comando — por isso `create_engine(..., hide_parameters=True)` em `app/core/db.py`.
- **Nenhum endpoint sem autenticação** (fora `/saude` e `/saude/banco`). Toda rota usa uma das dependências de `app/auth/dependencies.py` (`PodeVer`, `PodeLancar`, `PodePrestacao`, `PodeAdministrar`).
- **Schema só muda por migration Alembic versionada, revisada em PR.** Nunca editar migration já aplicada; correção vira migration nova.
- **Migration não roda no servidor de aplicação.** `DATABASE_URL_MIGRATIONS` nunca vai para o Render: é a role dona das tabelas.

## Onde estão as coisas

- `backend/app/core/` — `config.py` (um `Settings` só), `db.py` (sessão, `Base`, schema) e `erros.py` (envelope de erro).
- `backend/app/auth/` — token de pessoas, papéis e a regra de permissões (`permissoes.py`).
- `backend/app/models/` — `financeiro.py` (tabelas deste schema), `dominio.py` (vocabulário fechado: status, fontes, formas de pagamento — os mesmos textos da tela) e `pessoas.py` (leitura do contrato, **fora** do `Base`, para o Alembic nunca querer criar tabela em `pessoas`).
- `backend/app/services/` — regras de lançamento, filtros, painel/prestação de contas, comprovantes e auditoria.
- `backend/app/routers/` — rotas; `backend/app/schemas/` — formatos de entrada e saída.
- `backend/migrations/` — Alembic escopado ao schema `financeiro`.
- `backend/tests/` — suíte contra Postgres local descartável (precisa das migrations dos dois módulos).
- `backend/scripts/` — `valida_conexao.py` e `semear_demo.py` (dado fictício).
- `docs/API.md` — mapa tela → rota; `docs/PADROES_TECNICOS.md` — stack e contrato de API; `docs/DEPLOY.md` — Render e role de banco.

## Regras de domínio que não são óbvias

- **Lançamento nunca é apagado de verdade** (`excluido_em`): a tela tem "desfazer" e a auditoria precisa do registro. A `financeiro_app` nem tem `DELETE` nessa tabela.
- **`log_auditoria` é só inserção**, por GRANT e por gatilho. Toda alteração de lançamento, conta, categoria e acesso grava ali, na mesma transação.
- **`valor` no banco é sempre positivo**; o sinal vem de `tipo`. A API devolve com sinal porque é assim que a tela soma.
- **Vocabulário fechado tem CHECK no banco.** Mudou `app/models/dominio.py`, precisa de migration nova.

## O que copiar do módulo pessoas, e o que não

O módulo `pessoas` já resolveu, com revisão adversarial, coisas que valem para os dois: envelope de erro, middleware de proxy de um salto, pool pequeno, separação de roles de banco. **Copiar essas decisões é bom** — estão replicadas aqui e com o motivo escrito.

O que **não** se copia: o modelo de dados, as regras de negócio (RN01–RN14 são do domínio de pessoas) e as personas. O financeiro tem os seus, e eles precisam de spec própria antes de virar código.
