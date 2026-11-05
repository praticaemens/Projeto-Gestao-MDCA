# 002 — Projetos, Ciclos e Dias de Atividade

> Cobre o épico **EP-02 — Projetos e Ciclos** do backlog (US-05 a US-08). É a primeira spec cuja superfície é **compartilhada com o módulo financeiro** — `../../../CONTRATO-PROJETO-CICLO.md` manda aqui, e mudar campo depois de validado exige acordo dos dois times.

## Problema

A MDCA organiza o atendimento em **projetos** (permanentes) e **ciclos** (a edição anual de cada projeto). Tudo que tem data pendura no ciclo: matrícula, sessão, presença, e, do outro lado, orçamento e prestação de contas. Hoje isso vive em planilha, e a consequência conhecida (elicitação, `CONTEXTO_MDCA.md` §5.1) é que ninguém consegue responder com segurança "quantas crianças este projeto atendeu em 2025" nem "este ciclo já encerrou?".

O financeiro precisa amarrar verba a um projeto/ciclo **real e estável**; pessoas precisa que ninguém duplique ou renomeie esse conceito por fora.

## Fora de escopo

- **Matrícula de criança em ciclo** (`matricula`) — depende de `crianca`, que é a spec 003. Aparece aqui só como consumidora de `ciclo`.
- **Sessões e presenças** — spec 004. `dia_atividade` é a regra semanal; a sessão é a data concreta gerada a partir dela (RN12), e essa geração é da spec 004.
- **Qualquer campo financeiro** (orçamento, rubrica, verba, edital) — vive inteiramente no schema `financeiro` (`CLAUDE.md` da raiz).
- **Tela** (frontend) — fica para depois.

**Rotas HTTP entram nesta spec** (revisão do PR #1, B-1-1). A versão anterior desta seção as declarava fora de escopo; o PR #1 entrega:

- `GET /api/v1/projetos`, `POST /api/v1/projetos`, `PATCH /api/v1/projetos/{id}` (edição de dados e ativar/desativar);
- `GET /api/v1/ciclos` (filtro `projeto_id`), `POST /api/v1/ciclos`, `PATCH /api/v1/ciclos/{id}` (vigência, vagas e status);
- `GET /api/v1/ciclos/{id}/dias-de-atividade` e `PUT /api/v1/ciclos/{id}/dias-de-atividade` (substitui a grade inteira);
- `GET /api/v1/eixos-de-atuacao`.

Permissões conforme a tabela da seção "Permissões": leitura para todos os papéis, escrita só para `admin` e `coordenacao`.

## Regras de negócio

- **RN03**: um Projeto é permanente; um Ciclo é a edição anual dele. Tudo que tem data pendura no Ciclo.
- **RN04**: renovar um projeto **cria um Ciclo novo** vinculado ao mesmo Projeto — nunca um Projeto novo. A continuidade entre ciclos é registrada em `renovacao_de_ciclo_id`, não inferida por ano.
- **RN12**: um ciclo tem **dias de ocorrência** próprios (dia da semana + horário); as sessões da spec 004 são geradas a partir deles.
- **Projeto nunca é excluído** (análogo a RN01): vira `ativo = false`, continua existindo e continua referenciável pelo financeiro, inclusive anos depois.
- **RN09**: criar, alterar, desativar ou reativar projeto/ciclo gera registro de auditoria.
- `projeto.tipo` é lista fechada **mas extensível** (`CONTEXTO_MDCA.md` §5.6 #1): o terceiro tipo real ainda não foi confirmado pelo cliente.

## Comportamento esperado

**Cadastro de projeto (US-05)**
- Dado um `admin` ou `coordenacao`, quando cadastra um projeto com nome, tipo, eixo de atuação e descrição, então ele passa a existir e pode receber ciclos.
- Dado um projeto com ciclos e matrículas, quando alguém tenta excluí-lo, então o sistema não oferece exclusão — só desativação.
- Dado um projeto desativado, quando o financeiro consulta um ciclo antigo dele, então continua enxergando o projeto normalmente.

**Ciclo (US-06, US-07)**
- Dado um projeto, quando a coordenação abre um ciclo informando ano, vigência e vagas, então o ciclo nasce em `planejado`.
- Dado um ciclo `planejado`, quando começa o atendimento, então ele passa a `em_execucao`; ao terminar o ano, passa a `encerrado`.
  - **Comportamento provisório (até a P-1):** o status só anda para frente, um passo por vez (`planejado` → `em_execucao` → `encerrado`); voltar ou pular dá `409 transicao_de_status_invalida`.
- Dado um ciclo que renova outro, quando é criado, então guarda em `renovacao_de_ciclo_id` qual ciclo ele continua — e o projeto é o mesmo.

**Dias de atividade (US-08, RN12)**
- Dado um ciclo, quando a coordenação define que ele ocorre às terças e quintas das 14h às 17h, então esses dias ficam registrados e servem de base para gerar as sessões (spec 004).

## Permissões

| Recurso | admin | coordenacao | educador | psicologo |
|---|---|---|---|---|
| Projetos e ciclos | CRUD (sem excluir) | CRUD (sem excluir) | leitura | leitura |
| Dias de atividade | CRUD | CRUD | leitura | leitura |

Reproduz `CONTEXTO_MDCA.md` §10. "CRUD sem excluir" é literal: não existe rota de exclusão, e a role de banco não tem `DELETE` em `projeto` nem em `ciclo`.

**Fora do RBAC da aplicação:** o módulo financeiro lê `pessoas.projeto` e `pessoas.ciclo` direto no banco, com uma role somente leitura — ver contrato.

## Dados

Superfície pública (o que o financeiro referencia) está fixada no contrato. O DDL completo, com tipos e restrições, está em `plano.md`.

```
projeto        (id, nome, tipo, eixo_atuacao_id, descricao, ativo,
                criado_em, atualizado_em)
ciclo          (id, projeto_id, ano, data_inicio, data_fim, vagas, status,
                renovacao_de_ciclo_id, criado_em, atualizado_em)
dia_atividade  (id, ciclo_id, dia_semana, hora_inicio, hora_fim, criado_em)
```

**Uma mudança em relação ao contrato, que precisa do aceite do financeiro:** o contrato descreve `projeto.eixo` como texto/enum. Esta spec propõe `eixo_atuacao_id`, chave estrangeira escalar para a tabela `eixo_atuacao` que a spec 001 já criou — um eixo por projeto, como o contrato exige, mas sem duplicar o vocabulário em dois lugares onde ele pode divergir. O contrato já prevê essa alternativa explicitamente. Consequência para o financeiro: a role de leitura deles precisa de `SELECT` também em `pessoas.eixo_atuacao` (tabela de vocabulário, três linhas, sem dado pessoal).

## Critérios de aceite

- [ ] `admin` e `coordenacao` criam projeto; `educador` e `psicologo` só leem.
- [ ] Não existe rota de exclusão de projeto ou ciclo, e a role de banco da aplicação não tem `DELETE` nessas tabelas.
- [ ] Desativar um projeto não some com ele para o financeiro: `SELECT` continua devolvendo a linha.
- [ ] Criar um ciclo que renova outro guarda a referência, e o projeto é o mesmo dos dois.
- [ ] Um ciclo não aceita `data_fim` anterior a `data_inicio`, nem `vagas` menor ou igual a zero.
- [ ] Um dia de atividade não aceita `hora_fim` anterior ou igual a `hora_inicio`.
- [ ] Criar, alterar, desativar e reativar projeto ou ciclo geram entrada em `log_auditoria`.
- [ ] O financeiro consegue ler `projeto`, `ciclo` e `eixo_atuacao` com a role dele, e **não** consegue escrever em nenhuma das três.

## Perguntas em aberto

Estas perguntas precisam de resposta **antes** de a spec virar definitiva. As numeradas de 1 a 4 vêm da versão original; as marcadas com `P-` vêm das revisões dos PRs, e cada uma diz qual é o comportamento **provisório** do código até a resposta. Todas são do cliente (MDCA); as do time do financeiro estão no `CONTRATO-PROJETO-CICLO.md`.

1. **Um projeto pode ter dois ciclos no mesmo ano?** Se não puder, entra um `UNIQUE (projeto_id, ano)`. Não foi perguntado ao cliente, e a resposta muda o schema — por isso a restrição **não** está no DDL.
2. **Desativar um projeto exige data e motivo?** RN01 e RN13 exigem isso para criança e para pessoal; para projeto, nenhum documento diz. Hoje só existe `ativo`.
3. **Dois projetos podem ter o mesmo nome?** Sem resposta, não há `UNIQUE (nome)`.
4. **Qual é o terceiro tipo de projeto?** (`CONTEXTO_MDCA.md` §5.6 #1, e pergunta #1 do contrato.) O valor `a_definir` existe justamente para não travar o cadastro enquanto isso não vem.

- **P-1. Um ciclo pode voltar de status?** Por exemplo `em_execucao → planejado` marcado por engano, ou reabrir um `encerrado` fechado por engano. Se puder, quem pode fazer isso, e com motivo registrado? *Comportamento provisório até a resposta:* a máquina de estados só anda para frente, um passo por vez (`TRANSICOES_DE_STATUS` em `app/services/projetos.py`); qualquer volta dá `409`. (Revisão do PR #1, D-1-2.)
- **P-2. O tipo e o eixo de um projeto podem mudar depois que ele já teve ciclos?** Se mudar, vale retroativamente para os ciclos antigos (o financeiro lê o tipo atual)? *Comportamento provisório até a resposta:* `tipo` e `eixo` são editáveis a qualquer momento por `admin`/`coordenacao`, com auditoria `editar`, sem histórico além da auditoria. (Revisão do PR #1, D-1-4.)
- **P-8. Pode abrir um ciclo novo em projeto desativado?** *Comportamento provisório até a resposta:* pode — `criar_ciclo` só confere que o projeto existe. (Revisão do PR #1, S-1-2.)

Ver também as perguntas #3, #4 e #5 do `CONTRATO-PROJETO-CICLO.md` (ano fiscal, relevância de `vagas` para o financeiro, e se o encerramento de ciclo precisa notificar o financeiro ativamente).
