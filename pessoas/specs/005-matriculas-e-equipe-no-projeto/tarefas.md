# 005 — Tarefas

> Bloqueada por: spec 004 pronta e pergunta 1 (emenda à 002).

## Fase 0
- [ ] Responder perguntas 1–5 da spec; se a 1 for "sim, `ciclo.data_fim`", abrir emenda na `002/spec.md` e `tarefas.md`.

## Fase 1 — Schema
- [ ] Models e migration (`matricula`, `vinculo_equipe`), índice parcial.
- [ ] Testes: saída antes da entrada; duplicata ativa no mesmo ciclo recusada; duas ativas em ciclos distintos aceitas.
- [ ] `testa_privilegios.py` verde.

## Fase 2 — Serviços
- [ ] `services/matriculas.py` com RN11 e controle de vagas concorrente (teste com duas sessões reais).
- [ ] `services/equipe.py`.
- [ ] Auditoria de matricular/encerrar/vincular.

## Fase 3 — Rotas
- [ ] Rotas do plano §3, mais `PATCH /ciclos/{id}` se aprovado.
- [ ] Testes de RBAC.

## Fase 4 — Frontend
- [ ] Abas Crianças/Equipe no projeto, modal de adicionar, encerrar vínculo.
- [ ] Projetos no perfil da criança.
- [ ] lint, test, build limpos.
