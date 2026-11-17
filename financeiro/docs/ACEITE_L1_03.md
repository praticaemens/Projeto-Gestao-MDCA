# Aceite do Financeiro — L1-03

A L1-03 entrega a consulta administrativa da trilha financeira (US 20). O aceite integrado foi executado em 17/11/2026 no ambiente fictício `mdca-fin-l1`, com os backends na base `bd73f67` e a tela da L1-03 aplicada localmente. A [L1-01 e a L1-02](ACEITE_L1_01_A_02.md) registram a preparação do ambiente e os perfis de teste.

## 2.1 · Consulta no portal

Em **Financeiro → Auditoria**, o portal usa `permissoes.administrar` de `GET /api/v1/auth/eu` e consulta `GET /api/v1/auditoria?pagina=1&tamanho=10`. A lista mostra o total da API, autor, data, ação e entidade. O detalhe é somente leitura e apresenta os estados antes e depois quando disponíveis. Ao fechar o detalhe, a página selecionada continua aberta.

O portal distingue carregamento, trilha vazia, falha de consulta e acesso negado. Uma falha permite repetir a consulta na mesma página. Uma resposta `403` remove os dados da tela. Os [testes de sessão](../../mdca-telas/tests/app-sessoes.test.jsx) cobrem esses casos, a abertura pelo menu, as duas páginas e o detalhe.

## 2.2 · Aceite integrado

1. Reaproveite o [ambiente de aceite](../README.md#ambiente-de-aceite-do-portal-para-a-l1-02) e abra sessões separadas de administração e tesouraria. Confira `administrar: true` para a administração e `lancar: true`, `administrar: false` para a tesouraria em `GET /api/v1/auth/eu` do Financeiro. Reserve um projeto, uma conta e uma categoria fictícia de saída. Use histórico fictício suficiente para preencher duas páginas e registre o total inicial.
2. Como tesouraria, crie um gasto pago de R$ 120 e edite o mesmo lançamento para R$ 150 e depois para R$ 180. Faça também uma edição de projeto na API de Pessoas como administração e confirme o evento correspondente na auditoria de Pessoas.
3. Como administração, compare as duas primeiras páginas do portal e da API do Financeiro. Confira o total, a ordem, a ausência de IDs repetidos entre páginas e a ausência do evento de Pessoas. Abra a última edição e compare autor, data, ação, entidade e valores com a API. Recarregue o portal e repita a consulta. Como tesouraria, verifique o aviso no portal e o `403` da API.

| Conferência | Resultado registrado |
| --- | --- |
| Criação e edições | O lançamento fictício 15 retornou `201` na criação e `200` nas duas edições. Os eventos 41, 42 e 43 registraram a mesma entidade e a autoria da tesouraria. Os estados de edição registraram R$ 120 → R$ 150 e R$ 150 → R$ 180. |
| Paginação e recorte | As duas páginas retornaram `200`, sem IDs repetidos. O total passou de 30 para 33 nas duas respostas e na tela. O evento 44, confirmado na auditoria de Pessoas, ficou fora da trilha financeira. |
| Persistência | Após recarga e nova autenticação, as páginas, o total e o detalhe do evento 43 coincidiram com a primeira consulta. |
| Acesso da tesouraria | O portal exibiu acesso negado e a API retornou `403` com `sem_permissao`. |

### Imutabilidade

Prepare o [banco descartável da regressão](../README.md#regressão-de-acesso-da-l1-01), com volume separado do portal e migrações de Pessoas aplicadas antes das do Financeiro. Em `financeiro/backend`, execute:

```bash
.venv/bin/python -m pytest -q -p no:cacheprovider \
  tests/test_lancamentos.py::test_edicao_parcial_preserva_o_resto_e_audita \
  tests/test_lancamentos.py::test_role_da_aplicacao_nao_apaga_lancamento_nem_trilha \
  tests/test_lancamentos.py::test_trilha_e_imutavel_ate_para_a_role_dona \
  tests/test_lancamentos.py::test_financeiro_app_nao_le_a_trilha_de_pessoas
```

No aceite integrado, os quatro testes passaram. Eles conferiram autoria e valores da edição, restrições de escrita pelas roles de aplicação e dona, e isolamento da auditoria de Pessoas.
