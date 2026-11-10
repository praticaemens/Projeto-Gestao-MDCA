# 002 — Tarefas: Projetos, Ciclos e Dias de Atividade

> Decomposição de `plano.md`. Ordem importa: schema primeiro, serviços depois, rotas junto com as da spec 001.

## Fase 1 — Schema

- [x] Models `projeto`, `ciclo`, `dia_atividade` em `backend/app/models/`, com os mesmos padrões da spec 001 (naming convention, `server_onupdate=FetchedValue()` onde há trigger).
- [x] Migration `0006`: tabelas, índices, privilégio por coluna, `DELETE` explícito só em `dia_atividade`, triggers de `atualizado_em`.
- [x] `alembic check` vazio e ciclo `upgrade` → `downgrade` → `upgrade` exercitado.
- [x] Testes de constraint (`tests/test_projetos_no_banco.py`): vigência invertida, vagas zero, dia da semana fora de 1–7, horário invertido, grade duplicada, ciclo renovando a si mesmo, tipo inválido.
- [x] `scripts/testa_privilegios.py` continua verde — inclusive as regras de catálogo, que agora cobrem as tabelas novas.
- [ ] Aplicar a `0006` no Supabase (depois do aceite do financeiro sobre `eixo_atuacao_id`, ver abaixo).

## Fase 2 — Validação com o time do financeiro

- [x] **Enviado em 2026-09-22** para o time do financeiro: página com a superfície (`projeto`, `ciclo`, `eixo_atuacao`), o que mudou e as perguntas — <https://claude.ai/artifact/SnzAkwoTaAXgptYAGj8QFk>. Aguardando resposta.
- [ ] Enviar a superfície (`projeto`, `ciclo`) para validação. **Ponto que precisa de resposta deles:** o contrato descreve `projeto.eixo` como texto; a spec propõe `eixo_atuacao_id` (FK escalar), o que exige `SELECT` também em `pessoas.eixo_atuacao` para a role de leitura deles.
- [ ] Registrar o aceite em `../../../CONTRATO-PROJETO-CICLO.md`, seção "Histórico de mudanças", com data e quem validou de cada lado.
- [ ] Só então: migration com `GRANT SELECT` para a role do financeiro (por tabela, nunca `ON ALL TABLES`), depois que a role existir.

## Fase 3 — Serviços

- [ ] `app/services/projetos.py` — criar/atualizar/desativar projeto, criar/atualizar ciclo, mudar status, definir grade de dias. Auditoria na mesma transação; nenhum serviço commita.
- [ ] Testes: desativar projeto não some com ele; renovação guarda a referência; grade é substituída inteira e auditada uma vez.

## Fase 4 — Rotas

- [ ] Entram junto com as rotas da spec 001 (que também não existem ainda): `GET/POST /api/v1/projetos`, `PATCH /api/v1/projetos/{id}`, `GET/POST /api/v1/projetos/{id}/ciclos`, `PATCH /api/v1/ciclos/{id}`, `PUT /api/v1/ciclos/{id}/dias`.
- [ ] `admin` e `coordenacao` escrevem; `educador` e `psicologo` só leem. Sem rota de exclusão.

## Perguntas em aberto que bloqueiam "spec definitiva"

Ver `spec.md`. As três primeiras são do cliente e mudam o schema:

- [ ] Um projeto pode ter dois ciclos no mesmo ano? (Se não, entra `UNIQUE (projeto_id, ano)`.)
- [ ] Desativar projeto exige data e motivo, como criança e pessoal?
- [ ] Dois projetos podem ter o mesmo nome?
- [ ] Qual é o terceiro tipo de projeto?

## Rotas (2026-09-30)

- [x] `GET /api/v1/projetos` (filtro `ativo`, paginado) e `PATCH /api/v1/projetos/{id}` — leitura para os quatro papéis, escrita para `admin` e `coordenacao`, como a tabela de permissões desta spec.
- [x] `GET /api/v1/ciclos?projeto_id=` e `GET /api/v1/eixos-de-atuacao`.
- [x] `app/services/projetos.py::definir_ativo` — trava a linha (`FOR UPDATE`) antes de decidir, pelo mesmo motivo de `usuarios.definir_ativo`: ler-e-comparar perde a corrida e a mudança some sem auditoria. Não precisa do advisory lock de admins (não há contagem mínima a preservar aqui).
- [x] **Não existe rota de exclusão**, e há teste garantindo que `DELETE` responde 405 em projetos e usuários.
- [ ] Criar e editar projeto, ciclo e grade de dias por rota — o frontend ainda não tem essas telas.
