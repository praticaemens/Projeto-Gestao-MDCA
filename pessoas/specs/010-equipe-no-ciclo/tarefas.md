# 010 — Tarefas

> Bloqueada pela pergunta 1 (psicólogo) para a parte de permissões; schema e serviço podem começar antes.

## Fase 0
- [ ] Responder as perguntas 1–3 da `spec.md`.

## Fase 1 — Schema
- [ ] Model e migration, índices parciais, privilégio por coluna, sem `DELETE`.
- [ ] Testes de constraint (período invertido, duplicata ativa).
- [ ] `scripts/testa_privilegios.py` verde.

## Fase 2 — Serviços
- [ ] `services/equipe.py` com auditoria; ciclo encerrado recusado.
- [ ] Revogação de acesso encerra vínculos (teste com duas sessões).

## Fase 3 — Rotas e RBAC
- [ ] Rotas do plano; teste de `educador` sem vínculo recebendo 403.

## Fase 4 — Frontend
- [ ] Aba Equipe no projeto; lint, test, build limpos.
