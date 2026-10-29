# 004 — Tarefas: Cadastro de Crianças, Famílias e Responsáveis

> Decomposição de `plano.md`. **Nada daqui começa antes da Fase 0.** A ordem importa: schema, depois serviços, depois rotas — cada fase tipa a seguinte.

## Fase 0 — Aprovação (bloqueia o resto)

- [ ] Revisão de `spec.md` e `plano.md` pelo time de pessoas (constituição §2, Definition of Ready em `docs/PADROES_TECNICOS.md` §8).
- [ ] Levar as perguntas em aberto #1 a #4 da spec à coordenação da MDCA. As #1 a #3 mudam permissão ou schema; sem resposta, a spec segue com o padrão restritivo descrito nela, registrado como decisão provisória.
- [ ] Atualizar o `CONTEXTO_MDCA.md` §9.2 com o modelo aprovado (hoje ele é o "ponto de partida").

## Fase 1 — Schema

- [ ] Models `familia`, `responsavel`, `crianca` em `backend/app/models/`, com `server_onupdate=FetchedValue()` em `atualizado_em` e os `CHECK` com nome curto (a naming convention prefixa `ck_<tabela>_`).
- [ ] Migration `0008_criancas_familias`: tabelas, índices, privilégio por coluna, triggers de `atualizado_em`. **Sem** `GRANT DELETE`.
- [ ] `alembic check` vazio e ciclo `upgrade` → `downgrade` → `upgrade` exercitado num Postgres local.
- [ ] Testes de constraint: responsável sem contato, situação inconsistente (inativo sem motivo, ativo com data), nome em branco, família inexistente.
- [x] **Teste de catálogo com allowlist de `DELETE`** (`plano.md` §3): já existe, adiantado em 2026-10-29 por proteger também as tabelas atuais — `scripts/testa_privilegios.py::TABELAS_COM_DELETE`. Conferido por mutação (`GRANT DELETE` em `projeto` faz falhar). As tabelas desta spec ficam cobertas sem acrescentar nada: elas **não** entram na allowlist.
- [ ] `scripts/testa_privilegios.py` continua verde, com as regras de catálogo cobrindo as tabelas novas.

## Fase 2 — Serviços

- [ ] `app/services/criancas.py` (`plano.md` §5): família, responsável, criança, desativar/reativar. `FOR UPDATE` antes do "antes" da auditoria; nenhum serviço commita.
- [ ] Detecção de duplicidade (`plano.md` §4), com testes: acento, caixa e espaço não escondem a duplicata; data diferente não é duplicata; `confirmar_duplicidade` grava.
- [ ] Testes: desativar exige data e motivo; data no futuro recusada; reativar limpa os campos e a auditoria guarda o antes; contato do responsável muda para todos os irmãos.

## Fase 3 — Rotas

- [ ] `app/routers/criancas.py` com as rotas de `plano.md` §6, montado em `app/main.py`.
- [ ] RBAC: `admin`/`coordenacao` escrevem; `psicologo` lê; `educador` leva **403** em tudo. Teste para cada negação (PADROES §7).
- [ ] Nenhuma rota de exclusão: teste de 405 em `DELETE` nas três.
- [ ] Toda escrita gera `log_auditoria` com antes/depois — teste por entidade.

## Fase 4 — Dados fictícios e Done

- [ ] `seeds/dados.py`: famílias, responsáveis e crianças **inventados**, incluindo irmãos em projetos diferentes, uma criança desativada (com data e motivo) e um par de possíveis duplicados. Domínio de e-mail `seed.mdca.example`.
- [ ] Conferir no painel do Supabase que `pessoas` segue fora de *Exposed schemas*, e `SELECT has_schema_privilege('anon','pessoas','USAGE')` = `false` (DoD de tabela com dado pessoal, PADROES §1).
- [ ] Critérios de aceite da spec mapeados 1:1 para teste.
- [ ] **Antes de qualquer dado real:** justificativa de transferência internacional registrada (pergunta em aberto #7 da spec, `CONTEXTO_MDCA.md` §15).
