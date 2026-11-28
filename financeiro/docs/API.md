# API do módulo financeiro

Backend do portal financeiro do frontend (`mdca-telas/src/features/financeiro`, branch `refatoracao/modularizar-mdca-06-psicologia-calendario`). Cada rota abaixo substitui uma conta que a tela hoje faz em memória sobre `src/demo/financeiro.js`. Documentação interativa em `/docs` fora de produção.

Convenções: prefixo `/api/v1`, `Authorization: Bearer <token emitido pelo módulo pessoas>`, resposta em camelCase, erro no envelope `{"erro": {"codigo", "mensagem", "detalhes"}}` (`docs/PADROES_TECNICOS.md` §2).

## Tela → rota

| Tela / ação | Rota |
|---|---|
| Quem está logado, o que pode (`podeFinanceiro`, `ehAdm`) | `GET /auth/eu` → `permissoes.{ver, lancar, prestacaoContas, administrar}` |
| Listas fixas da tela (`STATUS_*`, `FONTES_RECURSO`, `FORMAS_PAGAMENTO`, `CATEGORIAS_*`) | `GET /opcoes` |
| `<select>` de projeto, `ProjetosScreen`, cards do `ProjetoDetalhe` | `GET /projetos`, `GET /projetos/{id}` (com `entradas`, `saidas`, `saldo`, `saldoRealizado`) |
| Contas do projeto (`contasDoProjeto`) | `GET /contas-financeiras?projeto=<id>\|geral` |
| Criar projeto → criar 3 contas | `POST /contas-financeiras/padrao` `{projetoId}` (idempotente) |
| Conta avulsa / renomear / desativar | `POST /contas-financeiras`, `PATCH /contas-financeiras/{id}` |
| `LancamentosScreen` (lista + filtros + busca) | `GET /lancamentos?projeto&conta&tipo&status&categoria&fonte&pagamento&inicio&fim&busca&pagina&tamanho` — devolve também `totais` |
| Botão "Exportar CSV" | `GET /lancamentos/exportar` (mesmos filtros) |
| `NovoLancamentoModal` | `POST /lancamentos` (corpo igual ao `onCreate` da tela) e, se houver arquivo, `PUT /lancamentos/{id}/comprovante` (multipart, campo `arquivo`) |
| `SidePanelLancamento` → Salvar | `PATCH /lancamentos/{id}` (parcial) |
| Baixar / remover comprovante | `GET` / `DELETE /lancamentos/{id}/comprovante` |
| Excluir → "Desfazer" | `DELETE /lancamentos/{id}` → `POST /lancamentos/{id}/restaurar` |
| `PainelFinanceiro` — cards, gastos por categoria, vencimentos | `GET /painel/resumo?projeto&inicio&fim` |
| Gráfico por mês / por dia, "Comparar com" | `GET /painel/serie?ano[&mes]&projeto` (uma chamada por série) |
| Opções de ano para comparar | `GET /painel/anos` |
| `PrestacaoContasScreen` | `GET /prestacao-contas?projeto&inicio&fim&apenas_concluidos` |
| Categorias (administradora) | `GET/POST /categorias`, `PATCH/DELETE /categorias/{id}` (`entrada`, `saida` e `item`) |
| Inventário e bens patrimoniais (US 7–12) | `GET/POST /itens`, `GET/PATCH /itens/{id}`, `POST /itens/{id}/baixa`, `PUT/GET/DELETE /itens/{id}/comprovante` |
| Patrimônio total e depreciação (US 11–12) | `GET /patrimonio/resumo?projeto&referencia` |
| Acessos ao portal | `GET /acessos`, `PUT /acessos/{usuarioId}` `{"papeis": ["tesouraria"]}` (substitui os do financeiro), `DELETE /acessos/{usuarioId}` |
| Trilha de auditoria | `GET /auditoria?entidade&entidade_id&usuario_id` |

## Formato do lançamento

Igual ao objeto da tela, para trocar o estado local pela API sem reescrever os componentes:

```json
{
  "id": 42, "tipo": "saida", "valor": -150.5,
  "data": "03/07", "dataISO": "2026-07-03", "vencimentoISO": null,
  "descricao": "Kit escolar", "rubrica": "Material didático", "categoriaId": 1,
  "status": "Pago", "projetoId": 3, "contaFinanceiraId": 10, "conta": "Conta corrente — Reforço escolar",
  "fonteRecurso": "Recursos próprios", "formaPagamento": "PIX",
  "contato": "Papelaria Central", "contatoDocumento": null, "doadorAnonimo": false, "observacoes": "",
  "cicloId": null,
  "comprovante": {"nome": "nf.pdf", "tipo": "application/pdf", "tamanho": 18211, "enviadoEm": "...", "url": "/api/v1/lancamentos/42/comprovante"},
  "criadoEm": "...", "atualizadoEm": "..."
}
```

- `valor` com sinal (saída negativa). Na criação, ou manda o sinal, ou manda `tipo` e o valor positivo.
- Filtros aceitam `todos`/`todas` como a tela manda; `projeto=geral` é "sem projeto".
- `rubrica` é o **nome** da categoria, sem distinguir maiúsculas.

## Regras que valem no servidor

As mesmas validações dos formulários da tela, com o campo em `detalhes[].campo`:
valor > 0; categoria existente, ativa e do mesmo tipo; status válido para o tipo; "A pagar"/"A receber" exigem `vencimentoISO`; projeto existente em `pessoas.projeto`; conta ativa e do **mesmo** projeto; comprovante PDF/JPG/PNG até 10 MB, tipo decidido pelo conteúdo.

## Papéis e permissões

| | ver | lançar | prestação de contas | administrar |
|---|---|---|---|---|
| `tesouraria` | ✓ | ✓ | | |
| `diretoria` | ✓ | | ✓ | |
| `coordenacao` | ✓ | | ✓ | |
| `admin` | ✓ | ✓ | ✓ | ✓ |

Desde a migration `0002_public` os papéis são uma lista só (`usuario_papel`), dos dois módulos. Não existe mais "admin só do financeiro": administrar é do `admin` geral, que concede `tesouraria`/`diretoria` por `PUT /acessos/{id}`. `/auth/eu` devolve `papeis` (todos) e `papeisFinanceiro` (os do módulo). Regra em `backend/app/auth/permissoes.py`.

Campos novos do lançamento, todos opcionais e sem tela ainda: `cicloId` (tem de ser do mesmo projeto), `contatoDocumento` e `doadorAnonimo` (o nome do doador anônimo não sai no CSV).

## Semântica dos números (a mesma da tela)

- **Saldo**: lançamentos concluídos (Pago/Recebido) com data até o fim do período.
- **Entradas/saídas do período** e **gráfico**: concluídos dentro do período.
- **Vencimentos**: não concluídos com vencimento no período.
- **Prestação de contas** e **saldo do projeto**: todos os status (o `saldoRealizado` do projeto, só concluídos).
- Lançamento excluído não entra em nada.
