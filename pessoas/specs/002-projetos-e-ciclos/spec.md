# 002 — Projetos, Ciclos e Dias de Atividade

> Cobre o épico **EP-02 — Projetos e Ciclos** do backlog (US-05 a US-08). É a primeira spec cuja superfície é **compartilhada com o módulo financeiro** — `../../../CONTRATO-PROJETO-CICLO.md` manda aqui, e mudar campo depois de validado exige acordo dos dois times.

## Problema

A MDCA organiza o atendimento em **projetos** (permanentes) e **ciclos** (a edição anual de cada projeto). Tudo que tem data pendura no ciclo: matrícula, sessão, presença, e, do outro lado, orçamento e prestação de contas. Hoje isso vive em planilha, e a consequência conhecida (elicitação, `CONTEXTO_MDCA.md` §5.1) é que ninguém consegue responder com segurança "quantas crianças este projeto atendeu em 2025" nem "este ciclo já encerrou?".

O financeiro precisa amarrar verba a um projeto/ciclo **real e estável**; pessoas precisa que ninguém duplique ou renomeie esse conceito por fora.

## Fora de escopo

- **Matrícula de criança em ciclo** (`matricula`) — depende de `crianca`, que é a spec 003. Aparece aqui só como consumidora de `ciclo`.
- **Sessões e presenças** — spec 004. `dia_atividade` é a regra semanal; a sessão é a data concreta gerada a partir dela (RN12), e essa geração é da spec 004.
- **Qualquer campo financeiro** (orçamento, rubrica, verba, edital) — vive inteiramente no schema `financeiro` (`CLAUDE.md` da raiz).
- **Rotas HTTP e tela** — esta spec entrega schema e serviços; as rotas entram junto com as da spec 001, que também ainda não existem.

## Regras de negócio

- **RN03**: um Projeto é permanente; um Ciclo é a edição anual dele. Tudo que tem data pendura no Ciclo.
- **RN04**: renovar um projeto **cria um Ciclo novo** vinculado ao mesmo Projeto — nunca um Projeto novo. A continuidade entre ciclos é registrada em `renovacao_de_ciclo_id`, não inferida por ano.
- **RN12**: um ciclo tem **dias de ocorrência** próprios (dia da semana + horário); as sessões da spec 004 são geradas a partir deles.
- **Projeto nunca é excluído** (análogo a RN01): vira `ativo = false`, continua existindo e continua referenciável pelo financeiro, inclusive anos depois.
- **RN09**: criar, alterar, desativar ou reativar projeto/ciclo gera registro de auditoria.
- `projeto.tipo` é lista fechada **mas extensível** (`CONTEXTO_MDCA.md` §5.6 #1): o terceiro tipo real ainda não foi confirmado pelo cliente.

## Comportamento esperado

**Cadastro de projeto (US-05)**
- Dado um `admin` ou `coordenacao`, quando cadastra um projeto com nome, tipo, eixo de atuação, **responsável** e descrição, então ele passa a existir e pode receber ciclos. O projeto nasce sem vigência — a vigência é do ciclo.
- Dado um projeto, o responsável é uma conta de usuário **ativa** do sistema; conta inexistente ou desativada é recusada. O responsável pode ser trocado, mas não removido.
- Dado um projeto com ciclos e matrículas, quando alguém tenta excluí-lo, então o sistema não oferece exclusão — só desativação.
- Dado um projeto desativado, quando o financeiro consulta um ciclo antigo dele, então continua enxergando o projeto normalmente.

**Ciclo (US-06, US-07)**
- Dado um projeto, quando a coordenação abre um ciclo informando ano, vigência e vagas, então o ciclo nasce em `planejado`.
- Dado um ciclo `planejado`, quando começa o atendimento, então ele passa a `em_execucao`; ao terminar o ano, passa a `encerrado`. Pela API o status só anda para frente, um passo por vez.
- Dado um ciclo cuja `data_fim` já passou (no calendário de Brasília), quando roda a rotina diária, então o sistema o encerra sozinho, registra na auditoria como ação de sistema e o marca como **pendente de renovação** — que o responsável do projeto encontra filtrando a lista de ciclos.
- Dado um ciclo `encerrado`, quando consultado, então tudo continua legível, mas nada nele pode ser alterado (dados, status ou dias de atividade).
- Dado um ciclo `encerrado`, quando a coordenação solicita a renovação, então o sistema cria um ciclo novo **no mesmo projeto**, em `planejado`, com `renovacao_de_ciclo_id` apontando para o anterior. Ciclo que ainda não encerrou, ou que já foi renovado, não pode ser renovado.
- Dado um projeto com vários ciclos, quando consulto seu histórico, então vejo todos os ciclos em ordem cronológica (pela vigência).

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
projeto        (id, nome, tipo, eixo_atuacao_id, responsavel_id, descricao, ativo,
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
- [ ] Criar projeto exige responsável, e o responsável precisa ser uma conta ativa.
- [ ] Um ciclo cuja `data_fim` passou é encerrado pela rotina diária, com auditoria, e aparece como pendente de renovação até ser renovado.
- [ ] Ciclo encerrado não aceita alteração de dados, status nem dias de atividade.
- [ ] Só ciclo encerrado pode ser renovado, e uma vez só — também garantido pelo banco (`uq_ciclo_renovacao_de_ciclo_id`).
- [ ] O histórico de ciclos de um projeto vem em ordem cronológica.
- [ ] Um ciclo não aceita `data_fim` anterior a `data_inicio`, nem `vagas` menor ou igual a zero.
- [ ] Um dia de atividade não aceita `hora_fim` anterior ou igual a `hora_inicio`.
- [ ] Criar, alterar, desativar e reativar projeto ou ciclo geram entrada em `log_auditoria`.
- [ ] O financeiro consegue ler `projeto`, `ciclo` e `eixo_atuacao` com a role dele, e **não** consegue escrever em nenhuma das três.

## Perguntas em aberto

Estas quatro precisam de resposta **antes** de a spec virar definitiva. As três primeiras são do cliente; a última é do time do financeiro.

1. **Um projeto pode ter dois ciclos no mesmo ano?** Se não puder, entra um `UNIQUE (projeto_id, ano)`. Não foi perguntado ao cliente, e a resposta muda o schema — por isso a restrição **não** está no DDL.
2. **Desativar um projeto exige data e motivo?** RN01 e RN13 exigem isso para criança e para pessoal; para projeto, nenhum documento diz. Hoje só existe `ativo`.
3. **Dois projetos podem ter o mesmo nome?** Sem resposta, não há `UNIQUE (nome)`.
4. **Qual é o terceiro tipo de projeto?** (`CONTEXTO_MDCA.md` §5.6 #1, e pergunta #1 do contrato.) O valor `a_definir` existe justamente para não travar o cadastro enquanto isso não vem.
5. **Quem pode ser responsável por um projeto?** (US-05.) Hoje é qualquer conta ativa, de qualquer papel. Se só `coordenacao` puder, é uma checagem a mais no serviço.
6. **Um ciclo pode ser renovado mais de uma vez?** (US-07.) Hoje não: a continuidade é uma cadeia, não uma árvore, e o banco garante. Se a MDCA abrir duas turmas a partir de um mesmo ciclo, isso muda.
7. **Ciclo que nunca saiu de `planejado` e passou da data final também encerra sozinho?** (US-06.) Hoje sim — o tempo dele acabou. A alternativa seria marcá-lo como "não realizado", o que exige um status novo e mudança de contrato.
8. **O que acontece com a pendência de renovação quando o responsável é desligado?** Hoje o projeto mantém o id antigo, e a pendência só aparece para quem listar sem filtro de responsável.
9. Ver também as perguntas #3, #4 e #5 do `CONTRATO-PROJETO-CICLO.md` (ano fiscal, relevância de `vagas` para o financeiro, e se o encerramento de ciclo precisa notificar o financeiro ativamente).
