# 004 — Tarefas: Cadastro de Crianças, Famílias e Responsáveis

> Decomposição de `plano.md`. A ordem importa: schema, depois serviços, depois rotas — cada fase tipa a seguinte.
>
> **Situação em 2026-10-29:** Fases 1 a 4 implementadas na branch `feat/pessoas/004-criancas-familias`, com as decisões provisórias da spec (educador 403, endereço e parentesco em texto livre, sem campos de ficha). **A Fase 0 continua aberta:** pela constituição §2, o PR só abre depois da aprovação do time. Se a revisão mudar alguma decisão, muda a spec e o código acompanha.

## Fase 0 — Aprovação (bloqueia o resto)

- [ ] Revisão de `spec.md` e `plano.md` pelo time de pessoas (constituição §2, Definition of Ready em `docs/PADROES_TECNICOS.md` §8).
- [ ] Levar as perguntas em aberto #1 a #4 da spec à coordenação da MDCA. As #1 a #3 mudam permissão ou schema; sem resposta, a spec segue com o padrão restritivo descrito nela, registrado como decisão provisória.
- [ ] Atualizar o `CONTEXTO_MDCA.md` §9.2 com o modelo aprovado (hoje ele é o "ponto de partida").

## Fase 1 — Schema

- [x] Models `familia`, `responsavel`, `crianca` em `backend/app/models/`, com `server_onupdate=FetchedValue()` em `atualizado_em` e os `CHECK` com nome curto (a naming convention prefixa `ck_<tabela>_`).
- [x] Migration `0008_criancas_familias`: tabelas, índices, privilégio por coluna, triggers de `atualizado_em`. **Sem** `GRANT DELETE`.
- [x] `alembic check` vazio e ciclo `upgrade` → `downgrade` → `upgrade` exercitado num Postgres local.
- [x] Testes de constraint: responsável sem contato, situação inconsistente (inativo sem motivo, ativo com data), nome em branco, família inexistente — `tests/test_criancas_no_banco.py`. **Pegou um defeito do plano:** o `CHECK` de situação como estava escrito aceitava inativo com motivo `NULL` (`length(btrim(NULL)) > 0` dá `NULL`, e `CHECK` que dá `NULL` passa). Corrigido com `motivo_desativacao IS NOT NULL` explícito.
- [x] **Teste de catálogo com allowlist de `DELETE`** (`plano.md` §3): já existe, adiantado em 2026-10-29 por proteger também as tabelas atuais — `scripts/testa_privilegios.py::TABELAS_COM_DELETE`. Conferido por mutação (`GRANT DELETE` em `projeto` faz falhar). As tabelas desta spec ficam cobertas sem acrescentar nada: elas **não** entram na allowlist.
- [x] `scripts/testa_privilegios.py` continua verde, com as regras de catálogo cobrindo as tabelas novas. `crianca.ativo` e `responsavel.ativo` entraram em `COLUNAS_COM_DEFAULT_QUE_A_APLICACAO_ESCREVE` (desativar é `UPDATE`).

## Fase 2 — Serviços

- [x] `app/services/criancas.py` (`plano.md` §5): família, responsável, criança, desativar/reativar. `FOR UPDATE` antes do "antes" da auditoria; nenhum serviço commita.
- [x] Detecção de duplicidade (`plano.md` §4), com testes: acento, caixa e espaço não escondem a duplicata; data diferente não é duplicata; `confirmar_duplicidade` grava.
- [x] Testes: desativar exige data e motivo; data no futuro recusada; reativar limpa os campos e a auditoria guarda o antes; contato do responsável muda para todos os irmãos.

## Fase 3 — Rotas

- [x] `app/routers/criancas.py` com as rotas de `plano.md` §6, montado em `app/main.py`.
- [x] RBAC: `admin`/`coordenacao` escrevem; `psicologo` lê; `educador` leva **403** em tudo. Teste para cada negação (PADROES §7).
- [x] Nenhuma rota de exclusão: teste de 405 em `DELETE` nas três.
- [x] Toda escrita gera `log_auditoria` com antes/depois — teste por entidade.

## Fase 4 — Dados fictícios e Done

- [x] `seeds/dados.py`: famílias, responsáveis e crianças **inventados**, incluindo irmãos (o "em projetos diferentes" só existe com as matrículas da spec 005), uma criança desativada (com data e motivo) e um par de possíveis duplicados. Domínio de e-mail `seed.mdca.example`.
- [ ] Conferir no painel do Supabase que `pessoas` segue fora de *Exposed schemas*, e `SELECT has_schema_privilege('anon','pessoas','USAGE')` = `false` (DoD de tabela com dado pessoal, PADROES §1).
- [x] Critérios de aceite da spec mapeados 1:1 para teste (`tests/test_criancas.py`, 37 testes; `tests/test_criancas_no_banco.py`, 16; `tests/test_seed.py`, 3 novos). Suíte inteira: 355.
- [ ] **Antes de qualquer dado real:** justificativa de transferência internacional registrada (pergunta em aberto #7 da spec, `CONTEXTO_MDCA.md` §15).
