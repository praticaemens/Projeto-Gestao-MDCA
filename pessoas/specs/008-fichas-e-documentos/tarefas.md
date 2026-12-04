# 008 — Tarefas

> Bloqueada por: 004 e pergunta 1 (RN08 × evolução), que também decide se depende da 007.

## Fase 0
- [ ] Responder perguntas 1–5 da spec.
- [ ] Converter os modelos de `fichas.js` do protótipo em definição declarativa no backend (só **campos**, nenhum dado preenchido).

## Fase 1 — Schema
- [ ] Migration `ficha` (imutável, `CHECK` de dono, unique parcial) e `modelo_ficha`.
- [ ] Testes de constraint e de privilégio (sem UPDATE/DELETE).

## Fase 2 — Serviços
- [ ] Validação de valores contra o modelo; `ficha_ja_preenchida`.
- [ ] Armazenamento dos documentos-base; URL assinada; auditoria de download.
- [ ] Teste: auditoria de ficha psicossocial não contém `valores_json`.

## Fase 3 — Rotas
- [ ] Rotas do plano §4; testes de 403 para admin/coordenacao no conteúdo de evolução.

## Fase 4 — Frontend
- [ ] Formulário genérico a partir do modelo, lista no perfil, downloads.
- [ ] lint, test, build limpos.

## Fase 5 — PDF
- [ ] Gerar PDF no servidor, auditado.
