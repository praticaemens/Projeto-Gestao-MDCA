# Instruções para agentes de codificação neste módulo (pessoas)

Este repositório é um monorepo com dois módulos independentes: `pessoas/` (aqui) e `financeiro/`. Se você chegou aqui a partir da raiz, releia o `CLAUDE.md` raiz primeiro. Leia **[CONTEXTO_MDCA.md](./CONTEXTO_MDCA.md)** inteiro antes de qualquer tarefa neste módulo — este arquivo é só um resumo operacional.

## Regra de fronteira com o módulo financeiro

- **Nunca crie ou altere tabela do financeiro.** Desde a migration `0008_public` (2026-11-10) os dois módulos dividem o schema `public`; as tabelas deste módulo são as de `backend/app/core/db.py::TABELAS_DO_MODULO`, e é por essa lista que o Alembic filtra o autogenerate. Tabela nova entra na lista no mesmo PR, com RLS, política e GRANT explícitos (não há mais default privilege no schema).
- `Projeto`, `Ciclo`, `usuario`, `papel`, `usuario_papel` e `log_auditoria` são deste módulo e o financeiro os usa (leitura, e escrita só na trilha `modulo = 'financeiro'` e nos papéis `tesouraria`/`diretoria`). Qualquer mudança de campo/tipo neles é mudança de contrato — ver `../CONTRATO-PROJETO-CICLO.md` antes de alterar.
- Nunca modele campo financeiro (orçamento, verba, nota fiscal) dentro de `pessoas` — isso vive inteiramente em `financeiro`.

## Regras inegociáveis

- **Não escreva código sem spec aprovada** em `specs/`. Se pedirem implementação sem spec, ofereça escrever a spec primeiro (modelo em `CONTEXTO_MDCA.md` §11.4).
- **Não invente regra de negócio.** Caso não coberto pela spec vira "Pergunta em aberto" — não vira suposição.
- **Ative a trava de segredo no seu clone:** `git config core.hooksPath .githooks`. O git não liga hooks sozinho, e sem ela um `git add -A` leva `.env` para o repositório — já aconteceu (2026-09-22). `infra/varre-segredos.sh` acha o que já entrou.
- **Nunca** dado real da MDCA em dev/teste — só dados fictícios. **Nunca** endpoint sem autenticação. **Nunca** bucket público. **Nunca** commitar `.env`/segredo. **Nunca** logar dado pessoal (nome, endereço, documento) em log de aplicação (stdout, exceções). `log_auditoria` é exceção deliberada e controlada a essa regra — ver constituição §1.
- Autorização é sempre verificada no **backend**, nunca só escondendo botão no frontend. Revogação de acesso é imediata: toda rota confere `usuario.ativo` a cada requisição, não só na emissão do token.
- Toda escrita relevante gera **auditoria** (RN09): quem, o quê, quando. **Exceção:** auditoria de `atendimento_conteudo` nunca inclui o texto do atendimento, só o metadado (RN08) — nem para `admin`.
- Criança/família/pessoal **nunca é excluído** — só desativado/desligado, com data e motivo (RN01, RN13).
- Schema só muda por **migration Alembic versionada, via PR revisado** — nunca editar migration já aplicada, nunca `CREATE TABLE IF NOT EXISTS` solto no startup.
- Stack já decidida (§8): FastAPI + Postgres/Supabase + Cloudflare Pages/R2 + **Render** (o backend saiu do Cloud Run em 2026-09-29, porque o Google passou a exigir depósito de R$ 150 — ver `docs/DEPLOY.md`). Não é ponto de discussão. Bibliotecas específicas e convenções de código: `docs/PADROES_TECNICOS.md`. **O módulo financeiro tem workspace próprio no Render** — só o banco é compartilhado; não "corrija" essa diferença.

## Fluxo (SDD)

`spec.md` (o quê/por quê) → `plano.md` (como) → `tarefas.md` (execução) → código. Specs vivem em `specs/NNN-nome/`, numeradas pelo épico do backlog que cobrem. `specs/000-constituicao.md` tem os princípios que nunca mudam.

## Onde estão as coisas

- `docs/RETOMADA.md` — **comece por aqui se está voltando ao projeto ou trocando de máquina**: estado atual, o que falta, problemas conhecidos e como subir o ambiente.
- `CONTEXTO_MDCA.md` — domínio, regras de negócio (RN01–RN14), modelo de dados proposto, permissões, riscos.
- `MDCA_Pessoas_Requisitos (1).docx` + `MDCA_Pessoas_Requisitos_Correcoes.docx` — backlog completo (épicos, user stories, spikes, priorização). Fonte do "o quê" antes de virar spec.
- `specs/` — specs por funcionalidade, numeradas por épico.
- `docs/PADROES_TECNICOS.md` — stack detalhada, contrato de API, convenções de nomenclatura, git/PR, CI, variáveis de ambiente, Definition of Ready/Done.
- `docs/PERSONAS.md` — lista fechada de atores/papéis; use-a na seção "Permissões" de toda spec nova.
- `docs/GUIA_FRONTEND.md` — onde cada arquivo do frontend mora, como adicionar uma tela nova (exemplo completo) e as regras de segurança do cliente.
- `docs/BACKUP.md` — backup diário das tabelas de pessoas no `public` (plano B), guardiões da chave e teste de restauração.
- `docs/RUNBOOK_PROJETO_NOVO.md` — criar o ambiente no Supabase do zero.
- `docs/RUNBOOK_ROTACAO.md` — rotação de credencial (vazamento, saída de alguém do time).
- `backend/app/` — `core` (config/segurança), `models`, `schemas` (Pydantic), `routers` (um por domínio), `services`, `auth`.
- `backend/migrations/`, `backend/tests/`.
- `backend/seeds/` — dados fictícios para as telas lerem do banco: `python -m seeds.dados_ficticios` (catálogo em `seeds/dados.py`, idempotente, recusa banco remoto sem `--confirmar-remoto` e `production` sempre).
- `backend/scripts/` — validar o `.env` sem abri-lo, teste de regressão de privilégio, criação do primeiro admin.
- `frontend/` — esqueleto React/TS pronto (rotas, sessão, cliente de API, tokens, tela de login). Leia `frontend/CLAUDE.md` antes de mexer, e `docs/GUIA_FRONTEND.md` para adicionar tela.

## Convenções rápidas

Domínio em português, técnico em inglês. Tabelas singular/snake_case no schema `public` (e na lista `TABELAS_DO_MODULO`), PK `id`, timestamps `criado_em`/`atualizado_em`. API REST plural, versionada (`/api/v1/criancas`). Branch por spec, com prefixo do módulo (monorepo compartilhado com financeiro): `feat/pessoas/NNN-nome`. Formatação é assunto de linter/CI, não de review. Detalhes completos em `docs/PADROES_TECNICOS.md`.
