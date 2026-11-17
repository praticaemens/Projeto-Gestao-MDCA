# Aceite do Financeiro — L1-01 e L1-02

Os ensaios foram executados em 16 e 17/11/2026 com dados fictícios, sobre a base `bd73f67`. A regressão da L1-01 incluiu a alteração em `test_cadastros.py` que acompanha este registro. O [roteiro do ambiente](../README.md#ambiente-de-aceite-do-portal-para-a-l1-02) descreve a preparação das APIs e do portal.

## L1-01 · Ambiente e acesso (1.1)

- No ambiente `mdca-fin-l1`, as revisões aplicadas coincidiam com os heads testados. Pessoas estava em `0009_telas_mdca` e Financeiro em `0002_public`. Pessoas respondeu `200` em `/saude`. Financeiro respondeu `200` em `/saude/banco`, com `banco: ok` e `usuario: financeiro_app`.
- Os perfis fictícios foram administração, diretoria, tesouraria e controle sem papel. O projeto inicial estava sem lançamentos, a conta ativa tinha saldo zero e havia cinco categorias ativas por tipo.
- Em PostgreSQL 17 descartável, com volume distinto do portal e migrações de Pessoas aplicadas primeiro, passaram dois testes do Financeiro e um de login de Pessoas. A conta candidata recebeu `403 → 200 → 403` com o mesmo token durante a concessão e a revogação de tesouraria. O controle recebeu `403`. A diretoria consultou com `200` e recebeu `403` ao tentar lançar. [Comandos da regressão](../README.md#regressão-de-acesso-da-l1-01)
- Na abertura da L1-02, tesouraria e diretoria entraram no portal em sessões separadas. `GET /api/v1/auth/eu` do Financeiro retornou `200` para os quatro perfis.

## L1-02 · Gastos, categorias e painel (1.2–1.4)

Reserve um projeto e uma conta fictícios por cenário, sem lançamentos no início. A tesouraria grava os lançamentos e a diretoria confere a prestação e o painel. As rotas da tabela usam o prefixo `/api/v1` no Financeiro.

| Cenário | Reprodução e resultado observado |
| --- | --- |
| **1.2 · Gasto e comprovante (US 1)** | Crie um gasto pago de R$ 150 com um PDF fictício válido de 10 MiB. O saldo foi de R$ 0 a −R$ 150. Após recarregar, o PDF baixado pelo mesmo ID coincidiu em tamanho e SHA-256 com o original. O `PUT` e o `GET` de `/lancamentos/{id}/comprovante` retornaram `200`. Um lançamento de valor zero retornou `422`. Em um segundo gasto válido de R$ 30, um arquivo inválido e um PDF de 10 MiB mais um byte foram recusados com `422`. O portal avisou da falha e o gasto continuou disponível com `comprovante: null`. |
| **1.3 · Categorias e rubricas (US 5)** | Registre R$ 40 e R$ 60 em Logística e R$ 20 em outra rubrica de saída. Os três cadastros retornaram `201` e persistiram após recarga. `/opcoes` retornou `200` com cinco categorias ativas por tipo. Um gasto com categoria de entrada retornou `422`. Na prestação, aplique a mesma seleção por rubrica na tela, no CSV e na resposta de `/prestacao-contas` (`200`). Os três mostraram dois gastos e R$ 100 de despesa em Logística. |
| **1.4 · Saldo e vencimentos (US 16)** | No mesmo projeto e mês, registre R$ 100 recebidos, R$ 40 pagos e R$ 25 a pagar no período. O painel e `/painel/resumo` mostraram saldo de R$ 60, entradas de R$ 100, saídas de R$ 40 e o vencimento de R$ 25. Após pagar mais R$ 100, mostraram saldo de −R$ 40 e saídas de R$ 140. O portal exibiu o saldo negativo em vermelho. `/lancamentos` retornou `200` com o mesmo recorte. |
| **1.4 · Comparação anual (US 18)** | Registre em janeiro R$ 100 recebidos e R$ 40 pagos no primeiro ano e R$ 140 recebidos e R$ 55 pagos no segundo. Inclua R$ 25 a pagar no segundo ano. Compare os anos na visão mensal e repita após recarga. Os rótulos de 2025 e 2026 e os totais realizados coincidiram com `/painel/serie` para cada ano e projeto (`200`). Os R$ 25 ficaram fora das séries realizadas. `/lancamentos` devolveu os cinco registros com `200`. |

Na L1-02, a saúde do processo de Pessoas foi confirmada em `/saude`. As revisões do banco foram consultadas diretamente na L1-01 e o Financeiro retornou `200` em `/saude/banco` nas duas etapas.

Consulte o [aceite da L1-03](ACEITE_L1_03.md) para a consulta de auditoria e os testes de imutabilidade no mesmo ambiente.
