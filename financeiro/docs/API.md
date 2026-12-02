# API do módulo financeiro

Backend do portal financeiro do frontend (`mdca-telas/src/features/financeiro`, branch `refatoracao/modularizar-mdca-06-psicologia-calendario`). Cada rota abaixo substitui uma conta que a tela hoje faz em memória sobre `src/demo/financeiro.js`. Documentação interativa em `/docs` fora de produção.

Convenções: prefixo `/api/v1`, `Authorization: Bearer <token emitido pelo módulo pessoas>`, resposta em camelCase, erro no envelope `{"erro": {"codigo", "mensagem", "detalhes"}}` (`docs/PADROES_TECNICOS.md` §2).

## Tela → rota

| Tela / ação | Rota |
|---|---|
| Quem está logado, o que pode (`podeFinanceiro`, `ehAdm`) | `GET /auth/eu` → `permissoes.{ver, lancar, prestacaoContas, administrar}` e `projetosIds` atuais da coordenação |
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
| Orçamento anual por projeto e categoria | `GET /orcamentos?exercicio&projeto`, `POST /orcamentos`, `PATCH /orcamentos/{id}`, `POST /orcamentos/avaliar-lancamento` |
| Patrimônio total e depreciação (US 11–12) | `GET /patrimonio/resumo?projeto&referencia` |
| Acessos ao portal | `GET /acessos`, `PUT /acessos/{usuarioId}` `{"papeis": ["tesouraria"]}` (substitui os do financeiro), `DELETE /acessos/{usuarioId}` |
| Trilha de auditoria | `GET /auditoria?entidade&entidade_id&usuario_id` |
| Pedidos de verba (quem trabalha no projeto pede, o financeiro decide) | `GET/POST /pedidos-verba`, `GET /pedidos-verba/{id}`, `POST /pedidos-verba/{id}/aprovar`, `/rejeitar`, `/cancelar` — ver `PEDIDOS_DE_VERBA.md` |

### Prestação mensal e pendência de NF (L1)

`GET /api/v1/prestacao-contas?modo=mensal&inicio=AAAA-MM-01&fim=AAAA-MM-DD&projeto=todos` seleciona explicitamente a apuração mensal; `inicio` e `fim` devem delimitar o mês completo. A resposta mantém `inicio`, `fim`, `itens` por rubrica e tipo, valores `realizados`, `previstos`, `vencidos` e `total`, totais de entradas/saídas, resultado e `pendenciasNF`. Lançamentos `Pago` ou `Recebido` são realizados; `A pagar`/`A receber` são previstos; `Vencido` é destacado como vencido. `Aguardando NF` não compõe os totais financeiros. A lista `pendenciasNF` é formada pelas saídas do período sem comprovante anexado, verificadas na tabela de comprovantes; anexar um arquivo remove a saída da lista automaticamente.

Sem `modo=mensal`, a resposta e a semântica legadas permanecem inalteradas, incluindo `apenas_concluidos`. Para compatibilidade, a API devolve `nfPendente` calculado pela ausência de comprovante em saídas; não é mais um campo editável. A tela de lançamentos permite filtrar registros com ou sem comprovante.

## Inventário e patrimônio (US 7–12)

| Operação | Rota e contrato |
|---|---|
| Listar itens | `GET /itens?tipo&categoria_id&projeto&status&busca&referencia&pagina&tamanho`; `projeto` aceita ID, `geral` ou `todos`. Responde `itens`, `total`, `pagina`, `tamanho` e `valorTotalFiltrado`. |
| Criar / consultar / editar item | `POST /itens` (201), `GET /itens/{id}`, `PATCH /itens/{id}`. A criação recebe `tipo`, `nome`, `categoriaId`, `dataAquisicao`, `quantidade` e `valorUnitario`; projeto e demais atributos são opcionais. Quantidade deve ser positiva, valor não negativo e a categoria deve ser ativa e do tipo `item`. |
| Dar baixa | `POST /itens/{id}/baixa` com `tipoBaixa` e `motivoBaixa` obrigatórios, `observacaoBaixa` opcional e `dataBaixa` opcional. Exige `administrar` (Admin); Tesouraria e coordenação recebem `403`. O item e a trilha de auditoria permanecem consultáveis no histórico. |
| Comprovante do item | `PUT`, `GET` e `DELETE /itens/{id}/comprovante`; upload multipart no campo `arquivo`, PDF/JPEG/PNG até 10 MB. |
| Consultar patrimônio | `GET /patrimonio/resumo?projeto&referencia` e `GET /patrimonio/relatorio?projeto&referencia`; `referencia` é uma data ISO (`AAAA-MM-DD`). O relatório contém `referencia`, `geradoEm`, `saldos`, `saldoContas`, `itens`, `valorItensPermanentesAquisicao` e `patrimonioTotal`. |
| Exportar patrimônio | `GET /patrimonio/exportacao?formato=pdf|xlsx&projeto&referencia`; exige autenticação e aplica o mesmo escopo e consulta do relatório. |

O cálculo usa lançamentos realizados (`Pago`/`Recebido`), não excluídos e com data até a referência, mais quantidade × valor de aquisição dos bens permanentes adquiridos até a referência e ainda ativos nela. Baixa na data de referência já remove o bem; aquisição na data já o inclui. Não há depreciação no resumo nem nos arquivos. PDF e XLSX informam referência e geração, detalham bens e saldos e conciliam com a consulta da tela. Todas as leituras, agregados e arquivos respeitam o escopo de projeto descrito abaixo. A migration de Pessoas `0010_leitura_equipe_financeiro` concede à role `financeiro_app` somente leitura das colunas `projeto_id`, `usuario_id` e `papel` em `public.projeto_membro`, com RLS. Pessoas continua como autoridade para os vínculos e alterações da equipe.

## Doações e privacidade

`GET /api/v1/doacoes` aceita filtros combináveis `inicio`, `fim`, `doador` (`pessoa`, `instituicao`, `anonimo`, `nao_informado`), `valor_minimo`, `valor_maximo`, `pagamento`, `projeto`, `pagina` e `tamanho`. A resposta inclui `itens`, `total` e `totais` (`valorTotal`, `quantidade`) calculados sobre toda a seleção filtrada, antes da paginação. Somente entradas cuja fonte de recurso é `Doações` são listadas. Registros antigos passam a `nao_informado`, exceto os explicitamente marcados anônimos; não se infere pessoa ou instituição pelo nome/documento.

`GET /api/v1/doacoes/exportar` aceita os mesmos filtros e produz CSV. Diretoria pode consultar, mas o servidor omite nome/documento; Tesouraria/Admin recebem identificação somente quando o registro não é anônimo. O anonimato prevalece para todos os papéis. O escopo por projeto é aplicado no servidor antes dos totais, da paginação e do CSV.

## Transparência pública agregada

`GET /api/v1/transparencia/publica` é anônimo e retorna snapshots mensais com totais de entradas recebidas e saídas pagas por rótulo público. A resposta contém somente mês, rótulo e valores agregados; não inclui nomes, documentos, observações, comprovantes ou IDs internos.

Somente Admin gerencia rótulos em `GET /api/v1/transparencia/categorias`, `PUT /api/v1/transparencia/categorias/{categoria_id}` (`{rotuloPublico}`) e `DELETE` da mesma rota. `POST /api/v1/transparencia/publicar` permite reprocessamento administrativo. O job diário usa `python -m app.scripts.publicar_transparencia`, no diretório `financeiro/backend`; configure o agendador do ambiente para executar `0 9 * * *` UTC, equivalente a 06:00 em `America/Sao_Paulo`. O job reconstrói e substitui os snapshots mensais, sem duplicar movimentos. Se algum movimento elegível não tiver rótulo, a operação retorna falha e mantém todos os snapshots anteriores. Para ativar em produção, cadastre o comando no serviço de agendamento com a variável `DATABASE_URL` da role `financeiro_app`.

## Orçamento anual

`GET /api/v1/orcamentos?exercicio=AAAA[&projeto=<id>]` retorna as linhas comparativas por projeto e categoria. Cada linha inclui `id`, `projetoId`, `projeto`, `exercicio`, `categoriaId`, `categoria`, `legado`, `idsLegados`, `limite`, `consumo`, `saldoDisponivel`, `valorExcedente`, `alertaPercentual` e `estado`. Os estados são `normal`, `excedido`, `sem_orcamento`, `sem_movimento` e `legado`. `projeto` omitido consulta a união de projetos autorizados; projeto fora do escopo ou Financeiro Geral explícito responde `403` para coordenação.

`POST /api/v1/orcamentos` recebe `{projetoId, exercicio, categoriaId, valorPrevisto, alertaPercentual?, observacoes?}`. `PATCH /api/v1/orcamentos/{id}` altera `valorPrevisto`, `alertaPercentual` ou `observacoes`. O limite é único por projeto, exercício civil e categoria ativa de saída. Linhas legadas sem categoria continuam agregadas como limite total do projeto e aparecem com `legado: true` e `categoriaId: null`.

`POST /api/v1/orcamentos/avaliar-lancamento` recebe `{projetoId, categoriaId, exercicio, valor}` e retorna `excede`, `limite`, `consumoAtual`, `consumoProposto`, `saldoDisponivel`, `excedente`, `requerConfirmacao` e `limitesAplicaveis`. Consumo usa saídas em `Pago`, `A pagar` ou `Vencido`; ignora entradas, lançamentos excluídos e `Aguardando NF`. O `POST /lancamentos` aceita `confirmarExcesso: true` para registrar gasto após confirmação explícita quando o cálculo apontar excedente; sem confirmação responde `409` e não grava o lançamento.

## Formato do lançamento

Igual ao objeto da tela, para trocar o estado local pela API sem reescrever os componentes:

```json
{
  "id": 42, "tipo": "saida", "valor": -150.5,
  "data": "03/07", "dataISO": "2026-07-03", "vencimentoISO": null,
  "descricao": "Kit escolar", "rubrica": "Material didático", "categoriaId": 1,
  "status": "Pago", "projetoId": 3, "contaFinanceiraId": 10, "conta": "Conta corrente — Reforço escolar",
  "fonteRecurso": null, "formaPagamento": "PIX",
  "contato": "Papelaria Central", "contatoDocumento": null, "doadorAnonimo": false, "observacoes": "",
  "cicloId": null,
  "comprovante": {"nome": "nf.pdf", "tipo": "application/pdf", "tamanho": 18211, "enviadoEm": "...", "url": "/api/v1/lancamentos/42/comprovante"},
  "criadoEm": "...", "atualizadoEm": "..."
}
```

- `valor` com sinal (saída negativa). Na criação, ou manda o sinal, ou manda `tipo` e o valor positivo.
- `projetoId` é obrigatório em entradas e saídas. `fonteRecurso` só se aplica a entradas: é obrigatória nelas e deve ser omitida ou enviada como `null` nas saídas (a API devolve `null` para saídas).
- Filtros aceitam `todos`/`todas` como a tela manda; `projeto=geral` é "sem projeto".
- `rubrica` é o **nome** da categoria, sem distinguir maiúsculas.

## Regras que valem no servidor

As mesmas validações dos formulários da tela, com o campo em `detalhes[].campo`:
valor > 0; categoria existente, ativa e do mesmo tipo; status válido para o tipo; "A pagar"/"A receber" exigem `vencimentoISO`; projeto obrigatório e existente em `pessoas.projeto`; conta ativa e do **mesmo** projeto; fonte de recursos obrigatória apenas em entradas; comprovante PDF/JPG/PNG até 10 MB, tipo decidido pelo conteúdo.

## Papéis e permissões

| | ver | lançar | prestação de contas | administrar |
|---|---|---|---|---|
| `tesouraria` | ✓ | ✓ | ✓ | |
| `diretoria` | ✓ | | ✓ | |
| `coordenacao` | ✓* | ✓* | ✓* | |
| `admin` | ✓ | ✓ | ✓ | ✓ |

Pedido de verba: `coordenacao`, `educador` e `psicologo` pedem (nos projetos de que são membros); `tesouraria`, `diretoria` e `admin` aprovam ou rejeitam — ninguém decide o próprio pedido. `/auth/eu` devolve `permissoes.pedirVerba`, `permissoes.aprovarVerba` e `projetosMembroIds`. Detalhes em `PEDIDOS_DE_VERBA.md`.

`*` Para coordenação, o acesso existe somente nos projetos em que `public.projeto_membro` tem vínculo com papel `coordenador`. A lista ampla e os totais retornam apenas esses projetos; um pedido explícito para outro projeto ou para o Financeiro Geral responde `403`. A criação, edição e consulta seguem o mesmo limite. O Financeiro consulta os vínculos novamente em cada requisição, então uma revogação passa a valer no pedido seguinte. `GET /auth/eu` devolve `projetosIds` para compor os seletores; a lista do cliente não substitui a autorização do servidor.

Tesouraria e Admin mantêm acesso financeiro amplo — **inclusive a prestação de contas** (confirmado com o time em 2026-12-01; até então esta tabela marcava a coluna só para Diretoria, e o errado era a tabela, não `permissoes.py::calcular`). Diretoria tem leitura geral e não pode gravar. Desde a migration `0002_public` os papéis são uma lista só (`usuario_papel`), dos dois módulos. Administrar é do `admin` geral, que concede `tesouraria`/`diretoria` por `PUT /acessos/{id}`. `/auth/eu` devolve `papeis` (todos) e `papeisFinanceiro` (os do módulo). Regra em `backend/app/auth/permissoes.py` e escopo em `backend/app/services/acesso_projeto.py`.

Campos opcionais do lançamento: `cicloId` (tem de ser do mesmo projeto), `contatoDocumento`, `doadorAnonimo` e `tipoDoador` (`pessoa`, `instituicao`, `anonimo` ou `nao_informado`). A classificação padrão e segura é `nao_informado`. O nome e o documento de um registro anônimo **não saem por nenhum caminho de leitura**: nem em `/doacoes`, nem no CSV de doações, nem em `GET /lancamentos` (onde `contato` volta `""` e `contatoDocumento` volta `null`), nem em `GET /lancamentos/exportar`. Basta uma das duas marcações — `doadorAnonimo` ou `tipoDoador: "anonimo"` — para mascarar, e o anonimato prevalece para todos os papéis. O nome segue guardado no banco para a auditoria; um PATCH que não mande `contato` não o apaga.

## Inventário: comprovante e campos adiados

O comprovante do item continua sendo um **arquivo**, enviado em `PUT /itens/{id}/comprovante` (multipart, campo `arquivo`), consultado em `GET /itens/{id}/comprovante` e removido em `DELETE /itens/{id}/comprovante`. São aceitos PDF, JPEG ou PNG de até 10 MB. O detalhe devolve metadados do arquivo e a URL de download.

O número da nota fiscal/recibo permanece fora deste contrato. A observação da baixa é devolvida como `observacaoBaixa` no item e registrada no evento de auditoria separada do motivo.

## Semântica dos números (a mesma da tela)

- **Saldo**: lançamentos concluídos (Pago/Recebido) com data até o fim do período.
- **Entradas/saídas do período** e **gráfico**: concluídos dentro do período.
- **Vencimentos**: não concluídos com vencimento no período.
- **Prestação de contas** e **saldo do projeto**: todos os status (o `saldoRealizado` do projeto, só concluídos).
- Lançamento excluído não entra em nada.
