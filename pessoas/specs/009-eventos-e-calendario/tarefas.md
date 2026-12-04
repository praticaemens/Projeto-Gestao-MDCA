# 009 — Tarefas

> Eventos e "Eventos futuros" podem começar antes da 004. Aniversário de criança espera a 004 e a pergunta 2.

## Fase 0
- [ ] Responder perguntas 1–6 da spec.

## Fase 1 — Schema
- [ ] Models e migration (`evento`, `evento_projeto`, preferências).
- [ ] Testes de constraint (hora invertida, cancelar sem motivo) e `testa_privilegios.py`.

## Fase 2 — Serviços
- [ ] `services/eventos.py` (auditoria, cancelar).
- [ ] `services/calendario.py`: visibilidade por papel e vínculo; aniversários derivados.
- [ ] Teste: `educador` não recebe evento nem aniversário de fora dos seus ciclos.

## Fase 3 — Rotas
- [ ] Rotas do plano §4; testes de RBAC.

## Fase 4 — Frontend
- [ ] "Eventos futuros" no Painel.
- [ ] Tela de evento, criação com vínculo a 0..N projetos.
- [ ] Calendário geral e do projeto, painel de camadas.
- [ ] lint, test, build limpos.
