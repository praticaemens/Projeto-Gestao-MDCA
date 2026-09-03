# Instruções para agentes de codificação — raiz do monorepo

Este repositório tem **dois módulos independentes**, de duas equipes diferentes: [`pessoas/`](./pessoas/CLAUDE.md) e [`financeiro/`](./financeiro/README.md). Antes de qualquer tarefa:

1. **Identifique em qual módulo a tarefa está.** Se for dentro de `pessoas/` ou `financeiro/`, leia o `CLAUDE.md`/README daquele módulo primeiro — ele manda dentro da própria pasta.
2. Se a tarefa mexe nos dois módulos ao mesmo tempo, ou na entidade Projeto/Ciclo, leia **[`CONTRATO-PROJETO-CICLO.md`](./CONTRATO-PROJETO-CICLO.md)** também.

## Regras que valem para o repositório inteiro

- **Nunca crie ou altere tabela fora do schema Postgres do seu próprio módulo.** `pessoas` só mexe no schema `pessoas`; `financeiro` só no `financeiro`. A única referência cruzada permitida é a descrita em `CONTRATO-PROJETO-CICLO.md`.
- **Nunca misture stack entre módulos** sem que os dois times concordem — cada módulo decide sua própria stack técnica (linguagem, framework, libs) na sua própria pasta de padrões.
- **Nunca commite dado real de criança/família, credencial ou `.env`** — vale para os dois módulos, sem exceção.
- PR pequeno, escopado a um módulo (branch `feat/<modulo>/NNN-nome`). Mudança em `CONTRATO-PROJETO-CICLO.md` é a única exceção que pode tocar os dois lados — nesse caso, PR revisado por alguém de cada time.
- Ambiente local sobe pelo `docker-compose.yml` desta raiz — um Postgres só, dois schemas. Não crie um `docker-compose.yml` novo dentro de um módulo para subir banco próprio.

## Onde estão as coisas

- `pessoas/` — módulo de gestão de pessoas (crianças, famílias, projetos, matrículas, presenças, psicossocial). Ver `pessoas/CLAUDE.md`.
- `financeiro/` — módulo financeiro, de outra equipe. Ver `financeiro/README.md`.
- `CONTRATO-PROJETO-CICLO.md` — fronteira de dados entre os dois módulos.
- `docker-compose.yml` + `infra/postgres-init/` — Postgres local compartilhado.
