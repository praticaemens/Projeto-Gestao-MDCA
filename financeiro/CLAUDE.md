# Instruções para agentes de codificação neste módulo (financeiro)

Monorepo com dois módulos independentes: `pessoas/` e `financeiro/` (aqui). Se você chegou da raiz, releia o `CLAUDE.md` de lá primeiro.

> Backend do portal financeiro em FastAPI (`docs/PADROES_TECNICOS.md` §1), construído a partir das telas de `mdca-telas/src/features/financeiro`. O mapa tela → rota está em `docs/API.md` — **mudou o formato de uma resposta, atualize lá e avise o frontend**.

## Regra de fronteira com o módulo pessoas

- **Nunca crie ou altere tabela de pessoas.** Desde a migration `0002_public` (2026-11-10) os dois módulos dividem o schema `public`. As tabelas deste módulo são as de `app/core/db.py::TABELAS_DO_MODULO`, e `migrations/env.py` filtra o autogenerate por essa lista (`include_name` e `include_object`). **Não remova esse filtro:** sem ele o Alembic lê as tabelas de pessoas e os schemas do Supabase (`auth`, `storage`, `vault`) como "tabelas removidas" e gera `drop_table` para cada uma — 35 drops, verificado pelo outro time. Rodar isso destrói o banco dos dois módulos.
- **Tabelas de pessoas: leitura, com duas exceções.** `projeto`, `ciclo`, `usuario` (sem `senha_hash`), `papel` e `usuario_papel` são só leitura — exceto que a `financeiro_app` concede e revoga `tesouraria`/`diretoria` em `usuario_papel` e grava a própria trilha (`modulo = 'financeiro'`) na `log_auditoria`, ambas limitadas por política de RLS. Tudo descrito em [`../CONTRATO-PROJETO-CICLO.md`](../CONTRATO-PROJETO-CICLO.md).
- **Nunca modele dado de criança, família, matrícula ou atendimento aqui.** Isso é do módulo pessoas, inclusive por LGPD: quanto menos lugares tocam dado de criança, melhor.

## Regras inegociáveis (valem para o repositório inteiro)

- **Nunca commite `.env`, credencial ou dado real.** O `.gitignore` da raiz cobre `.env`; não contorne.
- **Nunca logue dado pessoal** (nome, e-mail, documento) em log de aplicação. A mensagem de erro do SQLAlchemy carrega os parâmetros do comando — por isso `create_engine(..., hide_parameters=True)` em `app/core/db.py`.
- **Nenhum endpoint sem autenticação**, com exatamente três exceções: `/saude`, `/saude/banco` e `GET /transparencia/publica`. Toda outra rota usa uma das dependências de `app/auth/dependencies.py` (`PodeVer`, `PodeLancar`, `PodePrestacao`, `PodeAdministrar`).
  - A exceção da transparência é deliberada (decisão de 2026-12-01), e vale **só** para o `GET`. O que a sustenta, e o que a derruba se mudar: a rota lê a tabela `snapshot_transparencia` — um retrato **publicado** por `POST /transparencia/publicar` —, nunca o livro de lançamentos ao vivo; e o `TransparenciaPublica` só carrega mês, totais e rótulos públicos de categoria (`app/schemas/transparencia.py`). **Nenhum nome, documento, contato, projeto ou lançamento individual.** Pôr qualquer campo identificável nesse schema, ou fazer a rota consultar `lancamento` direto, reabre a discussão — não é ajuste de rotina. As rotas de administração do mapeamento (`listar`, `salvar`, `remover`, `publicar`) continuam sob `PodeAdministrar`.
- **Schema só muda por migration Alembic versionada, revisada em PR.** Nunca editar migration já aplicada; correção vira migration nova.
- **Migration não roda no servidor de aplicação.** `DATABASE_URL_MIGRATIONS` nunca vai para o Render: é a role dona das tabelas.

## Onde estão as coisas

- `backend/app/core/` — `config.py` (um `Settings` só), `db.py` (sessão, `Base`, schema) e `erros.py` (envelope de erro).
- `backend/app/auth/` — token de pessoas, papéis e a regra de permissões (`permissoes.py`).
- `backend/app/models/` — `financeiro.py` (tabelas deste schema), `dominio.py` (vocabulário fechado: status, fontes, formas de pagamento — os mesmos textos da tela) e `compartilhado.py` (as tabelas de pessoas que este módulo usa — no mesmo metadata para as FKs resolverem, **fora** da `TABELAS_DO_MODULO`, para o Alembic nunca querer criá-las).
- `backend/app/services/` — regras de lançamento, filtros, painel/prestação de contas, comprovantes e auditoria.
- `backend/app/routers/` — rotas; `backend/app/schemas/` — formatos de entrada e saída.
- `backend/migrations/` — Alembic filtrado pela `TABELAS_DO_MODULO`; versão em `public.alembic_version_financeiro`.
- `backend/tests/` — suíte contra Postgres local descartável (precisa das migrations dos dois módulos).
- `backend/scripts/` — `valida_conexao.py` e `semear_demo.py` (dado fictício).
- `docs/API.md` — mapa tela → rota; `docs/PADROES_TECNICOS.md` — stack e contrato de API; `docs/DEPLOY.md` — Render e role de banco.

## Regras de domínio que não são óbvias

- **Lançamento nunca é apagado de verdade** (`excluido_em`): a tela tem "desfazer" e a auditoria precisa do registro. A `financeiro_app` nem tem `DELETE` nessa tabela.
- **`log_auditoria` é uma só para os dois módulos, e só inserção**, por GRANT e por gatilho. A trilha deste módulo é a `modulo = 'financeiro'` — a única que a `financeiro_app` lê e grava (RLS). Toda alteração de lançamento, conta, categoria e acesso grava ali, na mesma transação.
- **Papéis numa lista só** (`usuario_papel`). A regra de verdade é `app/auth/permissoes.py::calcular` — esta linha é resumo, e quem diverge dela está errado:
  - `lancar`: `admin`, `tesouraria`, `coordenacao`;
  - `prestacao_contas`: `admin`, `tesouraria`, `diretoria`, `coordenacao` — **tesouraria vê a prestação de contas**, confirmado com o time em 2026-12-01 (até então este arquivo dizia que era só da diretoria, e o errado era o texto);
  - `administrar` (categorias, acessos, auditoria): só o `admin` geral;
  - `coordenacao` opera apenas nos projetos vinculados — o limite é do serviço de autorização em cada rota, não da tela.
- **`valor` no banco é sempre positivo**; o sinal vem de `tipo`. A API devolve com sinal porque é assim que a tela soma.
- **Vocabulário fechado tem CHECK no banco.** Mudou `app/models/dominio.py`, precisa de migration nova.

## O que copiar do módulo pessoas, e o que não

O módulo `pessoas` já resolveu, com revisão adversarial, coisas que valem para os dois: envelope de erro, middleware de proxy de um salto, pool pequeno, separação de roles de banco. **Copiar essas decisões é bom** — estão replicadas aqui e com o motivo escrito.

O que **não** se copia: o modelo de dados, as regras de negócio (RN01–RN14 são do domínio de pessoas) e as personas. O financeiro tem os seus, e eles precisam de spec própria antes de virar código.
