# 005 — Tarefas: Matrículas

> Decomposição de `plano.md`. **Situação em 2026-11-04:** Fases 1 a 3 implementadas na branch `feat/pessoas/003-005-006-fila-matriculas-frequencia`, com as decisões provisórias da spec. **A Fase 0 continua aberta:** pela constituição §2, o PR só abre depois da aprovação do time.

## Fase 0 — Aprovação (bloqueia o PR)

- [ ] Revisão de `spec.md` e `plano.md` pelo time de pessoas.
- [ ] Levar as perguntas em aberto da spec à coordenação da MDCA.

## Fase 1 — Schema

- [x] Model e migration, com `CHECK` de situação coerente (com `IS NOT NULL` explícito no motivo), privilégio por coluna, trigger de `atualizado_em`, sem `DELETE` nas tabelas de registro.
- [x] `alembic check` vazio e ciclo `upgrade` → `downgrade` → `upgrade` no Postgres local.
- [x] `scripts/testa_privilegios.py` verde, com as colunas de situação na allowlist de escrita de default.

## Fase 2 — Serviço e rotas

- [x] Serviço com auditoria na mesma transação e linha travada antes do "antes".
- [x] Rotas com RBAC no backend e teste de cada negação.
- [x] Nenhuma rota de exclusão (teste de 405).

## Fase 3 — Testes e dados fictícios

- [x] Critérios de aceite mapeados para teste em `tests/test_matriculas.py`, conferidos por mutação (quebrar a regra faz o teste falhar). Suíte inteira: 398.
- [x] Seed (`seeds/dados.py`) com dados **inventados** desta spec.
