# 004 — Tarefas

> Bloqueada até as perguntas 1, 2, 4 e 5 da spec serem respondidas (ou assumidas por escrito pela equipe).

## Fase 0 — Decisões
- [ ] Responder perguntas 1–6 da `spec.md` e registrar aqui.

## Fase 1 — Schema
- [ ] Models `crianca`, `responsavel`, `situacao_socioeconomica`, `motivo_ingresso`.
- [ ] Migration; `alembic check`; ciclo upgrade→downgrade→upgrade.
- [ ] Testes de constraint (desativada sem motivo, nascimento futuro).
- [ ] `scripts/testa_privilegios.py` verde (sem `DELETE`, id/carimbos fora do `GRANT`).

## Fase 2 — Serviços
- [ ] `services/criancas.py`: criar, atualizar, desativar, reativar, com auditoria sem dado pessoal.
- [ ] `services/armazenamento.py`: validar/reencodar imagem, gravar no R2, URL assinada.
- [ ] Testes, incluindo mutação: remover a validação de tipo faz teste falhar.

## Fase 3 — Rotas
- [ ] Rotas da seção 3 do plano; envelope de erro e paginação do contrato.
- [ ] Testes de RBAC (educador fora do ciclo, psicologo escrevendo).

## Fase 4 — Frontend
- [ ] `types/`, `api/`, lista, perfil, foto, desativar/reativar (sem "Excluir").
- [ ] Rota em `rotas.tsx` e item em `navegacao.ts`.
- [ ] Testes de tela (403, vazio, erro).
- [ ] `npm run lint && npm test && npm run build` limpos.

## Fase 5 — Seed e deploy
- [ ] Catálogo fictício + `python -m seeds.dados_ficticios --conferir`.
