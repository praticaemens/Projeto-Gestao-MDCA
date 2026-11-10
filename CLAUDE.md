# Instruções para agentes de codificação — raiz do monorepo

Este repositório tem **dois módulos independentes**, de duas equipes diferentes: [`pessoas/`](./pessoas/CLAUDE.md) e [`financeiro/`](./financeiro/README.md). Antes de qualquer tarefa:

1. **Identifique em qual módulo a tarefa está.** Se for dentro de `pessoas/` ou `financeiro/`, leia o `CLAUDE.md`/README daquele módulo primeiro — ele manda dentro da própria pasta.
2. Se a tarefa mexe nos dois módulos ao mesmo tempo, ou na entidade Projeto/Ciclo, leia **[`CONTRATO-PROJETO-CICLO.md`](./CONTRATO-PROJETO-CICLO.md)** também.

## Regras que valem para o repositório inteiro

- **Nunca crie ou altere tabela de outro módulo.** Desde 2026-11-10 os dois módulos vivem no schema `public` (`CONTRATO-PROJETO-CICLO.md`, "Schema único"). O que é de cada time é uma **lista de tabelas**, em `app/core/db.py::TABELAS_DO_MODULO` de cada backend — é por ela que o Alembic decide o que pode tocar. Tabela compartilhada (`usuario`, `papel`, `usuario_papel`, `log_auditoria`, `projeto`, `ciclo`) é de pessoas; o que o financeiro lê e escreve nelas está no contrato.
- **Nunca misture stack entre módulos** sem que os dois times concordem — cada módulo decide sua própria stack técnica (linguagem, framework, libs) na sua própria pasta de padrões.
- **Nunca commite dado real de criança/família, credencial ou `.env`** — vale para os dois módulos, sem exceção.
- PR pequeno, escopado a um módulo (branch `feat/<modulo>/NNN-nome`). Mudança em `CONTRATO-PROJETO-CICLO.md` é a única exceção que pode tocar os dois lados — nesse caso, PR revisado por alguém de cada time.
- Ambiente local sobe pelo `docker-compose.yml` desta raiz — um Postgres só, um schema `public` para os dois módulos. Não crie um `docker-compose.yml` novo dentro de um módulo para subir banco próprio.
- **Toda tabela nova no `public` nasce com RLS ligado, política para a role de aplicação do módulo e GRANT explícito** — sem isso a Data API do Supabase a expõe. As migrations `0008_public` (pessoas) e `0002_public` (financeiro) têm o modelo.

## Onde estão as coisas

- `pessoas/` — módulo de gestão de pessoas (crianças, famílias, projetos, matrículas, presenças, psicossocial). Ver `pessoas/CLAUDE.md`.
- `financeiro/` — módulo financeiro, de outra equipe. Ver `financeiro/README.md`.
- `CONTRATO-PROJETO-CICLO.md` — fronteira de dados entre os dois módulos.
- `docker-compose.yml` + `infra/postgres-init/` — Postgres local compartilhado.
