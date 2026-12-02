# 008 — Tarefas

> Bloqueada por: 004 e pelas specs 007 (P-3, P-4, P-5) e 013 (P-1). A Ficha de Evolução **não** é tarefa desta spec: é da 007.

## Fase 0
- [ ] Responder perguntas 1–5 da spec.
- [ ] Converter os modelos de `fichas.js` do protótipo em definição declarativa no backend (só **campos**, nenhum dado preenchido).

## Fase 1 — Schema
- [ ] Migration `ficha` (imutável, `crianca_id` obrigatório, unique parcial) e `modelo_ficha`; sem `pessoa_id`.
- [ ] Testes de constraint e de privilégio (sem UPDATE/DELETE).

## Fase 2 — Serviços
- [ ] Validação de valores contra o modelo; `ficha_ja_preenchida`.
- [ ] Armazenamento dos documentos-base; URL assinada; auditoria de download.
- [ ] Teste: `POST /criancas/{id}/fichas` com o modelo `evolucao` é recusado (a rota da 007 atende).

## Fase 3 — Rotas
- [ ] Rotas do plano §4; testes de RBAC (papel sem acesso recebe 403) para fichas não psicossociais.

## Fase 4 — Frontend
- [ ] Formulário genérico a partir do modelo, lista no perfil, downloads.
- [ ] lint, test, build limpos.

## Fase 5 — PDF
- [ ] Gerar PDF no servidor, auditado.
