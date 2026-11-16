# Módulo Pessoas — Projeto-Gestao-MDCA

Módulo de gestão de pessoas (crianças, famílias, projetos, matrículas, presenças, psicossocial) do sistema da MDCA. Este repositório é compartilhado com o módulo financeiro (`../financeiro/`) — veja [`../README.md`](../README.md) para a visão do monorepo e [`../CONTRATO-PROJETO-CICLO.md`](../CONTRATO-PROJETO-CICLO.md) para a fronteira entre os dois módulos.

## Comece por aqui

1. [`CONTEXTO_MDCA.md`](./CONTEXTO_MDCA.md) — domínio, regras de negócio, stack, metodologia. Leia inteiro antes de codificar.
2. [`docs/PADROES_TECNICOS.md`](./docs/PADROES_TECNICOS.md) — bibliotecas, contrato de API, convenções de código, git/PR, CI.
3. [`docs/GUIA_FRONTEND.md`](./docs/GUIA_FRONTEND.md) — se você vai mexer em tela: estrutura de pastas, como adicionar tela nova, o que nunca pode entrar.
4. [`docs/PERSONAS.md`](./docs/PERSONAS.md) — papéis de acesso usados em toda spec.
5. [`specs/000-constituicao.md`](./specs/000-constituicao.md) — princípios que nunca mudam.
6. `specs/NNN-nome/` — spec de cada funcionalidade, seguindo SDD (spec → plano → tarefas → código).
7. `MDCA_Pessoas_Requisitos (1).docx` + `MDCA_Pessoas_Requisitos_Correcoes.docx` — backlog completo (épicos, user stories, spikes), fonte do "o quê" antes de virar spec.

Ambiente local: `../docker-compose.yml` (raiz do monorepo, compartilhado com o financeiro) sobe um Postgres único com um schema `pessoas` e um schema `financeiro`. Este módulo só cria tabela dentro do schema `pessoas` — nunca em `financeiro`. Backend em `backend/`, frontend em `frontend/`.
