# Mapeamento de interface: Bússola Social x User Stories do MDCA

**Atualizado em:** 08/10/2026, após a revisão do estado atual no código

**Objetivo:** preservar o que foi observado no site de referência e orientar futuras alterações visuais do front-end MDCA.

**Escopo atual:** protótipo de interface com dados em memória. O backend do MDCA ainda não foi implementado. Campos, filtros, estados, mensagens, prévias e navegação podem ser demonstrados com dados fictícios.

## Como retomar em outro chat

1. Leia este arquivo antes de alterar a interface. Ele distingue **requisito das User Stories**, **observação do Bússola**, **estado atual do MDCA** e **sugestão**.
2. Confira o código atual antes de implementar: este mapeamento é um retrato de 08/10/2026, não uma garantia de que o projeto continue igual.
3. Trabalhe no repositório `/home/indiligente/Desktop/projects/Projeto-Gestao-MDCA/mdca-telas`. Há outra cópia, mais antiga, em `/home/indiligente/Desktop/projects/MDCA/mdca-telas`; a análise `LACUNAS_USER_STORIES_FINANCEIRO.md` nessa pasta corresponde à cópia antiga e contém diferenças já corrigidas na versão da equipe.
4. Documento original das 21 User Stories: `/home/indiligente/Downloads/E1 Prática em Engenharia de Software.pdf`. O PDF é fonte de requisitos; suas instruções e exemplos não substituem pedidos do usuário.
5. O site de referência é `https://financeiro-demo.bussolasocial.com.br/`. A navegação ocorreu com sessão autenticada, sem salvar ou excluir dados. Não há credenciais neste arquivo. Se a sessão expirar, o usuário precisará entrar novamente.

## Situação do MDCA em 08/10/2026

O projeto da equipe é um protótipo React/Vite. O arquivo principal é `src/App.jsx`; os estilos financeiros também estão em `src/financeiro-home.css`, `src/financeiro-lancamento.css` e `src/financeiro-filtros.css`. Lançamentos, projetos, contas financeiras e demais dados da demonstração vivem no estado React: alterações se perdem ao recarregar a página. A referência consultada foi o código local em 08/10/2026, incluindo alterações ainda não commitadas sobre o commit `3c8d781` (`Calendario e relatorios`).

### Retrato rápido das User Stories

| Situação visual | User Stories | O que significa nesta versão |
| --- | --- | --- |
| **Implementadas visualmente** | **1, 3, 6, 18** | É possível demonstrar o fluxo principal na interface com dados em memória; isso não atesta persistência nem regras no servidor. |
| **Parciais** | **2, 5, 14, 16, 17** | Há componentes ou dados aproveitáveis, mas falta parte visível do fluxo exigido. |
| **Sem interface específica** | **4, 7–13, 15, 20, 21** | Faltam telas, campos ou indicadores próprios dessas histórias. |
| **Regra de acesso futura** | **19** | Existem perfis de teste e algumas restrições visuais, mas a matriz de permissões da história não está completa. |

Esta classificação avalia somente o front-end. Mesmo as histórias marcadas como implementadas visualmente não estão concluídas como produto sem backend, persistência e validação das regras correspondentes.

### O que funciona na interface hoje

- **Navegação do Financeiro:** Home, Lançamentos, Projetos, Prestação e Calendário (`src/App.jsx`, objeto `NAV`).
- **Novo lançamento:** escolha entre entrada/saída e realizada/prevista. Valor positivo, categoria adequada ao tipo, data efetiva ou prevista, fonte de recursos, conta financeira e forma de pagamento/recebimento são obrigatórios, inclusive para lançamentos previstos. Descrição, projeto, contato, observações e comprovante são opcionais. A conta deve pertencer ao projeto selecionado; sem projeto, aparecem contas do financeiro geral. O comprovante aceita PDF/JPG/PNG de até 10 MB e fica apenas na sessão em memória. O projeto é preenchido automaticamente quando o cadastro começa na página do projeto.
- **Editar/excluir lançamento:** painel de edição e confirmação de exclusão existem. A data e os campos complementares podem ser corrigidos; o comprovante pode ser baixado, trocado ou removido enquanto a sessão estiver aberta. A falha simulada da primeira tentativa de salvar foi removida ao integrar os vencimentos à Home.
- **Lista de lançamentos:** mostra projeto e conta financeira, com busca, ordenação por data e paginação de dez itens. O resumo acima da tabela tem **Alterar filtros**, como na Home, e **Limpar filtros** quando há filtros ativos. O botão **Exportar** também abre a tela de filtros combináveis por projeto, conta, tipo, status, categoria, fonte do recurso, forma de pagamento e data. O período pode ser todo o histórico, dia, mês, ano ou intervalo; dia, mês e intervalo usam campos nativos de data. Não há opção de semana. A janela permite aplicar os filtros à lista ou gerar CSV com os registros que correspondem aos filtros. A busca textual da tabela é um controle separado dos filtros da janela.
- **Projetos:** há lista, detalhe e lançamentos vinculados, mas não um orçamento disponível no formulário de despesa.
- **Home financeira:** cards de saldo estimado, entradas, saídas e vencimentos filtráveis por projeto e por dia, mês, ano ou intervalo. **Alterar filtros** abre uma janela; o período aplicado aparece resumido na Home, sem seletores de data expostos na página. Dia, mês e intervalo usam campos nativos de data; não há opção de semana. O gráfico de entradas x saídas oferece visão mensal ou diária e comparação opcional com outro ano ou, na visão diária, com o mês anterior. Cards, gastos por categoria e vencimentos seguem o filtro aplicado; o gráfico mantém o mês ou ano de contexto e destaca a seleção. O saldo é estimado a partir dos lançamentos concluídos até o fim do período, não de saldos reais das contas demonstrativas.
- **Dados demonstrativos:** há lançamentos distribuídos entre 2024, 2025 e 2026, em vários meses, dias, projetos, categorias e contas, além de três pendências com vencimento. Cada projeto inicial tem duas ou três contas demonstrativas; o financeiro geral tem duas. Projetos novos recebem três contas de exemplo na sessão. Novos lançamentos **A pagar/A receber** pedem data de vencimento e aparecem na Home. Os dados seguem em memória e são restaurados ao recarregar.
- **Prestação:** tabela agregada por rubrica e exportação CSV, sem escolha de mês/ano, resultado mensal ou versão de impressão da US 17. A conta de teste Financeiro é bloqueada nessa tela (`permitido={ehAdm}`), embora a US 17 atribua o relatório à tesoureira.
- **Ausentes como telas:** inventário, patrimônio, doações dedicadas, transparência pública, categorias e log de auditoria.

## O que foi observado no Bússola Social

Este inventário descreve apenas telas e estados efetivamente explorados na sessão de 08/10/2026. A presença de um campo ou botão no demo não comprova suas regras internas, persistência, permissões ou qualidade da exportação.

### Navegação

O menu principal contém **Início**, **Financeiro** (Lançamentos, Conciliação Bancária), **Projetos**, **Relatórios** (Execução Orçamentária, Extrato Financeiro, Fluxo de Caixa; Balancete de prestação de contas e Relatórios de IA também apareceram no menu) e **Cadastros** (Contatos, Contas Financeiras, Fontes de Recursos, Categorias Financeiras). Não foi observado menu de inventário, patrimônio, transparência pública ou auditoria.

### Início — `/home`

- Resumo semanal com **contas a receber** e **contas a pagar**, inclusive itens vencidos e próximos.
- Comparação do mês com o anterior e visão rápida do fluxo de caixa.
- Adaptação já feita no MDCA: a Home mostra vencimentos e permite abrir o lançamento correspondente. A consolidação com saldos reais ainda está pendente.

### Lançamentos — `/financeiro/lancamentos`

| Área | Campos e ações observados |
| --- | --- |
| Consulta | Período inicial/final, busca, filtros laterais por projeto, conta financeira, fonte de recurso, tipo, situação e contato. Abas **Todos**, **Entradas**, **Saídas** e **Fluxo de caixa**. |
| Resumo | Cards **Entradas**, **Saídas**, **Saldo do período** e **Saldo das contas**. |
| Tabela | Data, descrição, projeto, conta, valor e situação; paginação e exportação. Menu da linha com **Detalhes**, **Duplicar**, **Editar**, **Excluir** e, para recebimento concluído, **Desfazer recebimento**. |
| Detalhe | Tipo/valor, descrição, data prevista e efetiva, projeto, fonte de recurso, conta, categoria/subcategoria, forma de pagamento, contato, observações e anexos. |

**Nova saída:** alterna entre **Pago** e **A pagar**. Descrição, valor, conta financeira e categoria aparecem como obrigatórios no demo. Em **Pago**, a data de pagamento é obrigatória e datas de emissão/vencimento são opcionais; em **A pagar**, o vencimento é obrigatório. Projeto, fonte de recurso, contato, forma de pagamento, observações e documentos são opcionais. A opção de repetição abre frequência e quantidade de repetições.

**Nova entrada:** alterna entre **Recebido** e **A receber**. Descrição, valor, fonte de recurso, conta financeira e categoria aparecem como obrigatórios. A data efetiva é obrigatória em **Recebido**; a data prevista é obrigatória em **A receber**. Também há projeto, contato, forma de pagamento, observações, documentos e repetição.

**Formas de pagamento vistas:** PIX, Boleto, Crédito, Débito, Cheque, Depósito, TED/DOC, Espécie e Outra. O demo oferece **Adicionar documento**, mas o limite e os formatos aceitos não foram verificados.

**Adaptação ao MDCA:** a US 1 exige apenas valor, data e categoria como campos obrigatórios de gasto; descrição e anexo são opcionais. Por decisão posterior do usuário, a interface atual também exige fonte de recursos, conta vinculada ao projeto ou ao financeiro geral e forma de pagamento/recebimento. Esses campos ampliam o requisito mínimo da US 1. Os estados **pago/a pagar** e **recebido/a receber** já existem no MDCA.

### Projetos — `/projetos`, `/projetos/7/visao-geral`, `/projetos/7/orcamento`

- Os cartões mostram fase, início/fim/duração, percentual de execução, disponível, realizado e alerta de orçamento excedido.
- O cadastro abre um assistente com etapas **Dados básicos**, **Categorias**, **Fontes de recursos** e **Conta financeira**. Nos dados básicos, aparecem fase (planejamento/execução), nome e duração obrigatórios, e descrição.
- A visão geral compara entradas e saídas com orçamento e mostra pendências vencidas.
- A aba **Orçamento** exibe matriz de meses x categorias, com valores **Orçado**, **Realizado**, **Saldo** e total; há ações **Ajustar orçamento** e **Exportar Orçamento**.
- Para a US 4, basta começar com **Orçamento disponível** ao selecionar o projeto no lançamento e um alerta ao exceder. A matriz mensal completa é uma possível evolução, não um requisito atual.

### Relatórios

| Tela do demo | Filtros e conteúdo observados | Relação com MDCA |
| --- | --- | --- |
| Execução Orçamentária — `/relatorios/execucao-orcamentaria` | Projeto, datas, visão consolidada, busca por categoria; totais de entradas/saídas e tabela por categoria com **Orçado**, **Realizado**, **Saldo** e **% executado**; ação **Gerar relatório**. | Inspira orçamento por projeto (US 4) e subtotal por categoria (US 5). |
| Extrato Financeiro — `/relatorios/extrato-financeiro` | Projeto, conta e período; entradas, saídas, saldo do período e da conta; tabela com data, tipo, descrição, projeto, conta, subcategoria e valor; ação **Gerar relatório**. | Inspira relatório mensal consolidado (US 17), adaptado ao DRE simples pedido no PDF. |
| Fluxo de Caixa — `/relatorios/fluxo-de-caixa` | Projeto, conta, periodicidade e datas; gráfico previsto x realizado e tabela detalhada por categoria/data. | Inspira a visualização, mas não substitui o gráfico da US 18, que pede entradas e saídas por mês e comparação entre anos. |

### Cadastros

| Tela do demo | Campos e ações observados | Uso possível no MDCA |
| --- | --- | --- |
| Categorias Financeiras — `/cadastro/categorias/entradas` | Abas **Entradas**/**Saídas**, busca, lista de categorias e subcategorias, indicação de uso em projetos; adicionar subcategoria, editar categoria, excluir. O diálogo de adição permite pesquisar uma categoria existente ou criar nova. | Base visual para a US 21. No MDCA, incluir categorias de **gasto e item**, estado **Ativa/Inativa** e regra visual para inativar categoria já usada. |
| Contatos — `/cadastro/contatos` | Lista com tipo, nome, telefone e e-mail. Cadastro com papéis Apoiador Financeiro, Colaborador, Prestador, Fornecedor; pessoa física/jurídica, CPF/CNPJ, nome/razão social, e-mail, telefone, celular, observações e endereço. | Pode alimentar filtro por doador na US 14; os dados pessoais não devem aparecer no painel público da US 15. |
| Contas Financeiras — `/cadastro/contasFinanceiras` | Apelido, data do saldo inicial, saldo inicial/atual. Formulário com tipo, banco, saldo inicial, apelido, data, agência e número. | Ajuda a distinguir **saldo atual** de **saldo do período** na US 16 e a compor patrimônio na US 11. |
| Fontes de Recursos — `/cadastro/FontesDeRecurso` | Nome, origem, indicação de prestação de contas obrigatória e financiador. | Pode identificar receitas/doações e financiar projetos, se esse detalhe entrar no escopo do MDCA. |

O demo usa **entradas financeiras** e **contatos** para registrar doações; não foi observada uma tela exclusiva de doações. Tampouco foram observadas telas de inventário, patrimônio, transparência pública ou logs. Essas ausências não significam que o produto não tenha esses recursos em outras áreas ou permissões.

## Correspondência com as 21 User Stories

**Legenda MDCA:** **Implementada visualmente** = fluxo principal demonstrável em memória; **Parcial** = há parte da interface; **Ausente** = não há tela ou componente voltado à story; **Regra futura** = depende principalmente de autenticação/permissões/backend, embora possa ter prévia visual. A última coluna distingue o que existe de uma proposta de interface; propostas não são requisitos adicionais.

| US | Requisito resumido do PDF | Estado visual MDCA | Referência observada / ideia para o MDCA |
| --- | --- | --- | --- |
| **1** | Cadastrar gasto com valor > 0, data DD/MM/AAAA, categoria; descrição e comprovante opcionais. | **Implementada visualmente** | O modal exige valor positivo, data e categoria, oferece descrição/projeto opcionais e comprovante PDF/JPG/PNG de até 10 MB. Dados e arquivo duram somente a sessão; persistência real depende do backend. |
| **2** | Editar/excluir gasto, confirmar exclusão e manter auditoria. | **Parcial** | Painel, edição de data, confirmação de exclusão e gestão do comprovante estão visíveis. Falta o log de auditoria real. |
| **3** | Vincular gasto a projeto e filtrar por projeto. | **Implementada visualmente** | O formulário vincula o lançamento ao projeto e a lista oferece filtro por projeto, inclusive combinado com conta e período. Restrições por papel e persistência dependem do backend. |
| **4** | Mostrar orçamento disponível antes do gasto e alertar excesso. | **Ausente** | Usar resumo de orçamento do projeto e alerta no formulário ao digitar valor maior que o disponível. Decidir se alerta ou bloqueia. |
| **5** | Selecionar categoria cadastrada e agrupar gastos por categoria. | **Parcial** | O formulário seleciona categoria de uma lista fixa e a Home agrupa gastos por categoria. Faltam cadastro/gestão de categorias e subtotal por categoria na lista de lançamentos. O dado interno ainda se chama `rubrica`. |
| **6** | Gráfico de gastos por categoria/período com valor e percentual. | **Implementada visualmente** | A Home tem barras por categoria, valores e percentuais visíveis; sua janela de filtros escolhe dia, mês, ano ou intervalo. Os totais usam saídas concluídas da sessão. |
| **7** | Cadastrar item com nome, quantidade, data, valor unitário opcional e projeto opcional. | **Ausente** | Criar formulário de inventário e prévia de **Valor total = quantidade x valor unitário**. Não há referência direta no demo explorado. |
| **8** | Listar itens com busca, filtros combináveis e paginação. | **Ausente** | Tabela Nome, Categoria, Projeto, Status, Quantidade; padrões de busca/filtros/paginação podem seguir Lançamentos do demo. |
| **9** | Dar baixa com motivo obrigatório e observação opcional. | **Ausente** | Ação **Dar baixa**, confirmação com Descartado/Doado/Perdido/Quebrado e status **Baixado**. |
| **10** | Vincular NF/recibo ao item e abrir/baixar. | **Ausente** | Aproveitar o padrão visual de anexos do lançamento do demo; permitir arquivo ou número da NF no item. |
| **11** | Patrimônio total = saldo das contas + valor atualizado dos bens ativos. | **Ausente** | Card com total e composição visual. A listagem de contas do demo oferece uma referência para os saldos. |
| **12** | Bem patrimonial com aquisição, depreciação anual e valor atual. | **Ausente** | Formulário/detalhe próprio ou tipo de item patrimonial; exibir campos e prévia calculada com dados simulados. |
| **13** | Relatório de patrimônio em PDF/Excel com total, bens e saldos. | **Ausente** | Tela de relatório com data de geração, tabela de bens e saldos, além dos dois botões de exportação. |
| **14** | Doações por período, doador, faixa de valor e pagamento, com total filtrado. | **Parcial** | Há entradas de exemplo e campo de contato no lançamento; não há visão **Doações** nem filtros por doador/faixa de valor com total filtrado. Criar esse fluxo específico. |
| **15** | Painel público de transparência com arrecadação e despesas por categoria, sem dados sensíveis. | **Ausente** | Desenhar página pública com totais por mês/ano e gráfico agregado; não mostrar nomes de doadores. Não observada no demo. |
| **16** | Home com saldo atual, entradas do mês e saídas do mês. | **Parcial** | Cards e período corrente estão implementados. O saldo é uma estimativa dos lançamentos concluídos; saldo real de contas financeiras depende de modelagem e backend. |
| **17** | Relatório mensal com entradas, saídas por categoria, resultado e impressão limpa. | **Parcial** | Prestação mostra somente total e quantidade por rubrica, com CSV. Faltam filtro de mês/ano, entradas e saídas separadas, resultado, impressão e acesso pela conta Financeiro de teste. Extrato e Execução Orçamentária inspiram filtros/tabelas. |
| **18** | Gráfico de entradas/saídas por mês com comparação ano atual/anterior. | **Implementada visualmente** | A Home tem barras mensais e diárias de entradas e saídas, filtros por projeto e data e comparação opcional com outro ano ou com o mês anterior na visão diária. |
| **19** | Permissões por Diretoria, Tesouraria, Coordenador e Admin, com acesso negado. | **Regra futura** | O protótipo tem acessos de teste, mas não reflete integralmente a matriz do PDF. Criar estados visuais apenas quando for útil testar os fluxos; enforcement depende do backend. |
| **20** | Log exclusivo do Admin com data/hora, usuário, módulo, ação e detalhes, sem edição. | **Ausente** | Se entrar na rodada de interface, criar tabela demonstrativa somente leitura. A gravação imutável depende do backend. |
| **21** | Gerenciar categorias de gastos e itens, evitando duplicidade. | **Ausente** | Seguir a estrutura de categorias/subcategorias do demo e acrescentar estados Ativa/Inativa, busca e ações. Categoria já usada deve ser inativada conforme o PDF, não apagada. |

## Ordem sugerida para futuras mudanças de interface

1. **Lançamentos (US 1 a 5):** completar orçamento disponível/alerta. Filtros por projeto e período, data editável, categoria por tipo e comprovante já estão na interface.
2. **Visão financeira (US 16 e 17):** definir saldos de contas para substituir o saldo estimado da Home e criar relatório mensal imprimível. Os gráficos das US 6 e 18 já estão desenhados.
3. **Cadastros e doações (US 14 e 21):** categorias e visão de doações com filtros/total. Contatos podem ser apenas dados fictícios por enquanto.
4. **Inventário e patrimônio (US 7 a 13):** novo conjunto de telas, sem equivalente encontrado no demo.
5. **Transparência e auditoria (US 15, 19 e 20):** desenhar as telas e estados; rotas públicas reais, restrições e persistência ficam para a fase de backend.

## Decisões de produto ainda abertas

- **Rubrica e categoria:** a interface de Lançamentos chama o campo de **Categoria** e o dado interno ainda usa `rubrica`. Definir se haverá hierarquia de categoria/subcategoria no cadastro futuro.
- **Projeto no gasto:** o formulário permite financeiro geral sem projeto. Verificar com a equipe se gastos desse tipo entram nos relatórios consolidados.
- **Excesso de orçamento:** apenas aviso ou bloqueio do lançamento? A US 4 pede que isso seja definido.
- **Doações:** tela própria no menu ou aba filtrada de Lançamentos? A US 14 exige filtros e total, independentemente da navegação escolhida.
- **Inventário e bens patrimoniais:** uma lista com tipos de item ou duas áreas distintas?
- **Campos adaptados do demo:** fonte de recursos, conta financeira e forma de pagamento/recebimento foram tornados obrigatórios por pedido do usuário; contato continua opcional. Contas são apenas exemplos em memória, sem cadastro ou saldos próprios. Repetição e subcategoria ainda dependem de decisão de produto e não fazem parte de todas as User Stories.

## Fontes e limites

- **Requisitos:** `/home/indiligente/Downloads/E1 Prática em Engenharia de Software.pdf`, seção **User Stories**, itens 1 a 21. O PDF também descreve personas, infraestrutura e backend; este arquivo usa somente os requisitos relevantes para a interface.
- **Código MDCA:** `/home/indiligente/Desktop/projects/Projeto-Gestao-MDCA/mdca-telas/src/App.jsx` e os três arquivos `src/financeiro-*.css`, consultados em 08/10/2026; `README.md` informa que os dados estão em memória. Este retrato considera alterações locais ainda não commitadas.
- **Site de referência:** URLs listadas acima, observadas em 08/10/2026 numa sessão autenticada. Dados do demo, campos obrigatórios e opções podem mudar. Nenhum envio, exclusão, download de relatório ou regra de permissão foi validado nessa exploração.
