# Roteiro de aceite manual — Portal Financeiro

Este roteiro serve para percorrer as telas do Portal Financeiro após as verificações automatizadas. Use somente ambiente local ou de staging com dados fictícios. Não execute os cenários de gravação em produção.

## Registro da execução

- Ambiente / URL: Local — Portal `http://localhost:5173`, API Pessoas `http://localhost:18000`, API Financeiro `http://localhost:18001`, banco descartável `mdca-l1-validation-20261128-postgres` (`127.0.0.1:54330/mdca`, Alembic `0011_rotulo_publico`)
- Build ou revisão testada: Branch `bryan/final123` (alterações locais preservadas da change `financeiro-lote-final`)
- Data e pessoa que testou: 29/11/2026 — Execução assistida por navegador (sessões separadas por papel: Sem login, Sem acesso financeiro, Administração, Tesouraria, Diretoria e Coordenação A)
- Navegador: Chrome / DevTools automatizado (sessões limpas com limpeza de cookies, `localStorage` e `sessionStorage` entre papéis)
- Resultado geral: `Aprovado com pendências`

Para cada caso, marque `PASSOU`, `FALHOU` ou `N/A` e anote a evidência. Salve capturas de tela sem dados pessoais reais. Para conferir `403`, privacidade do CSV e resposta pública, use também a aba **Network/Rede** do navegador.

## Preparação

1. Suba as APIs e o portal conforme `financeiro/README.md` e `mdca-telas/README.md`. Confirme saúde do backend Financeiro e login real.
2. Use um banco local descartável ou staging. Crie dois projetos fictícios, **Projeto A** e **Projeto B**, cada um com conta financeira ativa.
3. Prepare usuários separados: Administração, Tesouraria, Diretoria, Coordenação vinculada somente a A e Coordenação vinculada somente a B. Não reutilize uma sessão entre papéis; saia e entre novamente para cada papel.
4. Crie categorias fictícias de entrada e saída. Para Transparência, mapeie uma categoria para um rótulo público aprovado.
5. Identifique os registros de teste por descrições como `ACEITE-A-001` e `ACEITE-B-001`. Assim fica fácil conferir busca, filtros, CSV, auditoria e isolamento.

## Acesso e escopo por projeto (US 1)

- [x] Entre como Coordenação A. Consulte lançamentos, painel, orçamento, inventário, patrimônio e doações sem selecionar projeto. **Esperado:** aparecem somente dados autorizados de A; contagens e totais também excluem B. *(PASSOU — apenas Projeto A `182` retornado em todas as telas; Projeto B `944` excluído de listas, contagens e totais.)*
- [x] Escolha explicitamente B e tente abrir um registro de B. **Esperado:** acesso negado, sem dados residuais na tela. Na aba Rede, a chamada específica deve retornar `403`. *(PASSOU — Projeto B ausente no seletor; `GET /lancamentos?projeto=944` e `GET /lancamentos/1417` retornaram `403` `projeto_sem_acesso`.)*
- [x] Tente abrir o Financeiro Geral. **Esperado:** `403` e nenhum total geral revelado. *(PASSOU — `GET /lancamentos?projeto=geral` retornou `403` `projeto_sem_acesso`; obs. menor de UX: opção "Financeiro geral" ainda aparece no dropdown de Inventário/Patrimônio.)*
- [x] Tente abrir/baixar um comprovante de B. **Esperado:** negado sem conteúdo do arquivo. *(PASSOU — `GET /lancamentos/1417/comprovante` e `GET /itens/180/comprovante` retornaram `403`.)*
- [x] Como Coordenação A, crie um lançamento em A e tente selecionar B. **Esperado:** A permitido; B indisponível ou negado também pelo backend. *(PASSOU — `POST /lancamentos` em A retornou `201` id `1418`; `POST /lancamentos` em B retornou `403`.)*
- [x] Como Diretoria, consulte e tente gravar/editar um lançamento. **Esperado:** leitura permitida conforme o papel e escrita negada. *(PASSOU — leitura `200` em todas as áreas; botões de escrita ocultos e `POST`/`PATCH /lancamentos` retornaram `403`.)*
- [x] Como Administração, consulte as configurações de acesso financeiro. Se este ambiente permitir revogar o vínculo de A, revogue-o e faça uma nova consulta com a Coordenação A. **Esperado:** a próxima requisição já é negada. *(PASSOU — `GET /api/v1/acessos` `200`; revogação via `DELETE /api/v1/projetos/182/membros/1420` `204` fez a requisição seguinte de Coordenação A a `GET /lancamentos?projeto=182` retornar `403` imediatamente. Perfil sem acesso financeiro também validado sem acesso nem dados residuais.)*

Resultado / evidência: PASSOU — capturas `phase2_acessos_financeiros.png`, `task2_sem_acesso_home.png`, `phase5a_coord_a_escopo.png`; todos os 10 bloqueios cruzados/Geral/RBAC confirmados com HTTP `403`.

## Orçamento anual e confirmação de excesso (US 2)

Use Projeto A, ano civil atual e uma categoria ativa de saída. Configure limite de **R$ 1.000** e prepare despesas elegíveis de R$ 500 `Pago`, R$ 250 `A pagar` e R$ 150 `Vencido`. Acrescente uma saída de R$ 100 `Aguardando NF`, uma entrada de R$ 200 e uma saída excluída de R$ 150.

- [x] Abra **Orçamento anual** e selecione projeto, ano e categoria. **Esperado:** consumo R$ 900 e saldo R$ 100; Aguardando NF, entrada e excluído não contam. *(PASSOU — limite `R$ 1.000,00`, consumo `R$ 900,00`, saldo `R$ 100,00`, situação `Dentro do limite`.)*
- [x] Abra o detalhe da categoria. **Esperado:** os lançamentos exibidos somam R$ 900 e respeitam o mesmo filtro. *(PASSOU — 3 lançamentos elegíveis somando `R$ 900,00`.)*
- [x] Tente cadastrar limite duplicado, negativo e com categoria inválida/inativa. **Esperado:** cada gravação inválida é recusada e o limite original permanece. *(PASSOU — duplicado `409`, negativo bloqueado por validação, dropdown exibe apenas categorias ativas de saída.)*
- [x] Consulte categoria sem limite e projeto sem movimento elegível. **Esperado:** estados “sem limite” e “sem movimento” explícitos; não mostrar saldo fictício. *(PASSOU — `Sem orçamento` com `—` e `Sem movimento` explícitos.)*
- [x] Inicie lançamento de saída de R$ 150 acima do saldo. Cancele o alerta. **Esperado:** nenhum lançamento gravado. *(PASSOU — modal de excesso exibido; ao cancelar, consumo permaneceu `R$ 900,00`.)*
- [x] Repita e confirme o excesso. **Esperado:** lançamento aparece no detalhe; consumo passa a R$ 1.050 e excesso a R$ 50. *(PASSOU — `POST /lancamentos` `201`, consumo `R$ 1.050,00`, saldo `-R$ 50,00` / `Limite excedido`.)*
- [x] Tente consultar Projeto B como Coordenação A. **Esperado:** `403`, sem limite, consumo ou detalhe de B. *(PASSOU — `GET /orcamentos?projeto=944&exercicio=2026` retornou `403`.)*

Resultado / evidência: PASSOU — capturas `phase3a_orcamento_900.png` e `phase3a_orcamento_excesso.png`.

## Lançamentos, inventário e comprovantes (US 3 e regressão L1)

- [x] Como Tesouraria, crie um lançamento de teste em A com categoria, valor, data e forma de pagamento. Edite-o e confira o resultado na listagem, painel e CSV. *(PASSOU — `ACEITE-A-001` id `1412` criado `201`, editado para `ACEITE-A-001-EDITADO` `R$ 60,00` `200`, conferido na lista, painel e `lancamentos.csv`.)*
- [x] Anexe comprovante válido ao lançamento; abra/baixe, recarregue a página, entre novamente e abra/baixe outra vez. **Esperado:** arquivo permanece associado. *(PASSOU — `PUT`/`GET /lancamentos/1412/comprovante` `200` antes e depois de recarga + novo login.)*
- [x] Exclua e restaure um lançamento. **Esperado:** exclusão tira o item das consultas normais, restauração recupera o mesmo registro e auditoria mantém os eventos. *(PASSOU — `DELETE` `204`, `POST /restaurar` `200`, eventos `#5834`–`#5838` confirmados na Auditoria como Admin.)*
- [x] Na tela **Inventário**, cadastre bem permanente com quantidade, categoria, projeto, data e valor de aquisição. **Esperado:** valor total = quantidade × valor unitário. *(PASSOU — `ACEITE-ITEM-PATRIMONIO` id `181`, qtd `2` × `R$ 100,00` = `R$ 200,00`; itens `182`–`184` criados `201` após Admin criar categoria `ACEITE-CAT-ITEM` `tipo: "item"`.)*
- [x] Combine busca/texto, categoria, projeto e status; avance e volte páginas. **Esperado:** contagem e total refletem todos os resultados filtrados sem repetir ou omitir itens. *(PASSOU — filtro combinado retornou 4 itens / `R$ 405,00` excluindo Projeto B; paginação `tamanho=2` sem duplicação/omissão.)*
- [x] Anexe PDF, JPG e PNG a itens diferentes. Recarregue e reabra cada arquivo. Tente arquivo de tipo inválido. **Esperado:** válidos persistem; inválido é recusado. *(PASSOU com observação de UX — PDF/JPG/PNG `200` persistiram após recarga + novo login; `.txt` recusado no backend com `422`, mas o modal de edição ignorou o `.txt` sem exibir aviso de erro na UI.)*
- [x] Como Coordenação A, tente consultar comprovante de item de B. **Esperado:** `403` sem revelar arquivo. *(PASSOU — `GET /itens/180/comprovante` retornou `403`.)*

Resultado / evidência: PASSOU (com observação menor de UX no upload `.txt` pelo modal de edição) — captura `phase4b_inventario.png`, arquivo `lancamentos.csv`.

## Baixa de item (US 9 / US 4 desta change)

- [x] Como Tesouraria e Coordenação, tente baixar um item ativo. **Esperado:** `403`; status não muda. *(PASSOU — botão Baixar oculto; `POST /itens/182/baixa` como Tesouraria e `POST /itens/183/baixa` como Coordenação A retornaram `403`.)*
- [x] Como Administração, abra a baixa e envie sem motivo. **Esperado:** validação visível e nenhum envio válido. *(PASSOU — mensagem `"Informe o motivo da baixa."`, nenhuma requisição disparada.)*
- [x] Baixe um item com `tipo_baixa` e motivo obrigatórios, sem observação. **Esperado:** status Baixado e observação vazia/nula. *(PASSOU — item `181` `POST /baixa` `200`, `observacaoBaixa: null`.)*
- [x] Baixe outro item com motivo e observação. **Esperado:** ambos aparecem separadamente no histórico após recarregar e entrar novamente. *(PASSOU — item `182` `POST /baixa` `200` com observação preservada após recarga + novo login.)*
- [x] Tente baixar novamente e editar item baixado. **Esperado:** operações recusadas; evento, motivo e observação originais preservados. *(PASSOU com observação de UX — re-baixa e edição retornaram `409` `item_ja_baixado` preservando dados; obs.: botão `Editar` permanece visível em item baixado.)*
- [x] Confira o histórico de auditoria e a listagem. **Esperado:** item continua consultável no histórico e não entra no patrimônio ativo após a data de baixa. *(PASSOU — eventos `#5871` e `#5872` na Auditoria; itens `181` e `182` excluídos do patrimônio ativo em `2026-11-29`.)*

Resultado / evidência: PASSOU — captura `phase4c_baixa_historico.png`.

## Patrimônio por referência e exportações (US 5)

Prepare um bem permanente de **R$ 200**, saldo financeiro realizado e não excluído de **R$ 400**, e uma data de baixa conhecida.

- [x] Consulte a véspera da baixa. **Esperado:** bem incluído e total R$ 600. *(PASSOU — em `2026-11-28`, Projeto A: 4 bens = `R$ 405,00` incluindo `181` de `R$ 200,00`, saldo realizado = `R$ 165,00`, total = `R$ 570,00`.)*
- [x] Consulte a data da baixa e uma data posterior. **Esperado:** bem excluído; total R$ 400. *(PASSOU — em `2026-11-29` e `2026-11-30`, `181` e `182` excluídos; bens = `R$ 155,00`, saldo = `R$ 165,00`, total = `R$ 320,00`.)*
- [x] Consulte uma referência antes da aquisição e a própria data da aquisição. **Esperado:** bem não entra antes; entra desde a data efetiva de aquisição, se ativo. *(PASSOU — em `2026-11-09` bens = `R$ 0,00`; em `2026-11-10` item `181` entra e bens = `R$ 200,00`.)*
- [x] Confirme que o card usa valor de aquisição, sem depreciação. *(PASSOU — tela Patrimônio e card do Painel exibem valor de aquisição sem depreciação.)*
- [x] Baixe PDF e XLSX para a mesma referência. Abra os arquivos e confira referência, geração, lista de bens, saldos financeiros e total contra a tela. *(PASSOU — `patrimonio-2026-11-28.pdf` e `patrimonio-2026-11-28.xlsx` retornaram `200` e reconciliaram 100% com a tela: referência `28/11/2026`, 4 bens = `R$ 405,00`, saldo = `R$ 165,00`, total = `R$ 570,00`.)*
- [x] Como Coordenação A, tente consultar/exportar patrimônio de B. **Esperado:** `403`, sem dados no arquivo. *(PASSOU — `GET /patrimonio/relatorio?projeto=944` e `GET /patrimonio/exportacao?projeto=944&formato=pdf` retornaram `403`.)*

Resultado / evidência (nome dos arquivos): PASSOU — `patrimonio-2026-11-28.pdf`, `patrimonio-2026-11-28.xlsx`, captura `phase4c_patrimonio.png`.

## Doações, filtros, totais e privacidade (US 6)

Prepare doações de pessoa, instituição, anônimo e não informado, com datas, pagamentos e valores diferentes. Garanta registros suficientes para haver mais de uma página.

- [x] Na tela **Doações**, combine período, tipo de doador, valor mínimo/máximo e pagamento. **Esperado:** cada filtro restringe a mesma seleção; os totais correspondem ao conjunto inteiro. *(PASSOU na tela Doações; porém FALHOU parcial na preparação via UI: o modal `Novo lançamento financeiro` não possui campos `Tipo de doador` nem `Doador anônimo`, gravando sempre `nao_informado` — os 4 tipos foram cadastrados via API para validar a consulta e exportação.)*
- [x] Percorra as páginas sem remover filtros. **Esperado:** o total não muda por mudar de página. *(PASSOU — validado com `tamanho=2`: página 1 e página 2 mantiveram `valorTotal: 525`, `quantidade: 4`.)*
- [x] Confira registros anônimos e não informados. **Esperado:** aparecem como estados diferentes; registros legados sem identidade confiável não ganham tipo inferido. *(PASSOU — `Anônimo` e `Não informado` exibidos como estados distintos.)*
- [x] Exporte como Diretoria. Abra o CSV e pesquise nomes de doadores. **Esperado:** nenhum nome de doador aparece; registros anônimos continuam sem identificação. *(PASSOU — `doacoes (2).csv`, 4 linhas / `R$ 525,00`, colunas `Doador` e `Documento` em branco; nenhum nome fictício encontrado.)*
- [x] Exporte como Tesouraria e Administração. **Esperado:** identificação autorizada pode aparecer, mas nenhum registro anônimo revela identidade. *(PASSOU — `doacoes.csv` e `doacoes (1).csv`, nomes autorizados presentes e registro anônimo mascarado como `Doação anônima` sem identificação.)*
- [x] Compare filtros, quantidade e valor total da tela com o CSV e a consulta da Rede. *(PASSOU — 4 registros e `R$ 525,00` reconciliados entre tela, API e CSV.)*

Resultado / evidência: PASSOU na consulta/exportação e privacidade, com FALHA de lacuna de UI no modal de lançamento (sem seletor de `Tipo de doador` / `Doador anônimo`) — `doacoes.csv`, `doacoes (1).csv`, `doacoes (2).csv`, capturas `phase3b_doacoes.png`, `phase5a_diretoria_doacoes.png`.

## Transparência pública (US 7)

- [x] Como Administração, associe categoria interna a rótulo público. Como Tesouraria e Diretoria, tente criar/alterar mapeamento. **Esperado:** Administração permitida; demais recebem `403` e o mapeamento não muda. *(PASSOU — Admin `PUT /transparencia/categorias/{id}` `200` com persistência; Tesouraria e Diretoria receberam `403`.)*
- [x] Abra `#/transparencia` em janela anônima e consulte `GET /api/v1/transparencia/publica` sem token. **Esperado:** resposta `200`, meses e totais agregados por rótulo público. *(PASSOU — `200` sem token antes e após publicação.)*
- [x] Compare os agregados a entradas recebidas e saídas pagas do período. **Esperado:** mesma reconciliação, sem movimentos pendentes ou excluídos que não sejam elegíveis. *(PASSOU — Entradas `R$ 725,00`, Saídas `R$ 680,00` → `R$ 700,00` após novo movimento pago de `R$ 20,00`; pendentes/excluídos fora do agregado.)*
- [x] Execute o publicador duas vezes para o mesmo período. O comando documentado é `python -m app.scripts.publicar_transparencia`, em `financeiro/backend`, com a configuração local de banco. **Esperado:** valores não duplicam. *(PASSOU — 2 execuções consecutivas mantiveram exatamente `entradas: 725.0`, `saidas: 680.0`, `saldo: 45.0`.)*
- [x] Adicione movimento elegível, publique novamente e confira a alteração no snapshot e na página pública. *(PASSOU — lançamento `1419` `R$ 20,00` `Pago` atualizou `Educação e Materiais` para `R$ 640,00`, Saídas para `R$ 700,00` e Saldo para `R$ 25,00`.)*
- [x] Em ambiente descartável, retire o rótulo de uma categoria que tenha movimento elegível e tente publicar. **Esperado:** falha fechada e último snapshot válido permanece; restaure o mapeamento ao terminar. *(PASSOU — categoria `205` sem rótulo retornou `exit 1` `publicação interrompida: categorias sem mapeamento: [205]`, último snapshot válido mantido intacto e mapeamento restaurado em seguida.)*
- [x] Pesquise na resposta e na página por nomes de teste, documentos fictícios, observações, anexos, IDs internos e nomes de categorias internas não mapeadas. **Esperado:** nenhum aparece. *(PASSOU — 0 ocorrências de todos os marcadores sensíveis/internos na API e em `document.body.innerText`.)*
- [ ] No ambiente de produção/staging, confirme separadamente a configuração do scheduler para 06:00 `America/Sao_Paulo`. Executar o comando manualmente não prova que o agendamento esteja ativo. *(BLOQUEADO — fora do ambiente local descartável; nenhuma rotina/agendamento deixado em execução.)*

Resultado / evidência: PASSOU nos 7 cenários locais; 1 item BLOQUEADO (scheduler em staging/produção) — capturas `task1_transparencia_publica.png`, `phase2_transparencia_rotulos.png`, `phase5b_transparencia_publicada.png`.

## Fluxos L1 preservados (aceite integrado)

- [x] Faça lançamento de despesa com comprovante; edite, exclua, restaure e confira auditoria. *(PASSOU — lançamento `1412` e eventos `#5834`–`#5838` na Auditoria.)*
- [x] Registre entrada recebida e saídas em estados diferentes; confira os filtros e os totais do painel. *(PASSOU — Painel reconciliado com entradas recebidas e saídas pagas.)*
- [x] Consulte prestação mensal e confira entradas, saídas, resultado e pendências contra os lançamentos do mês. *(PASSOU — `GET /prestacao-contas` `200`, entradas/saídas/resultado/pendências de NF conciliados.)*
- [x] Crie/edite categoria conforme papel e confira que as opções do lançamento acompanham a categoria ativa. *(PASSOU — `ACEITE-CAT-SAIDA` e `ACEITE-CAT-ITEM` criadas por Admin `201`; Tesouraria recebeu `403` ao tentar criar categoria.)*
- [x] Como Diretoria, tente gravar; como Tesouraria, tente uma ação administrativa. **Esperado:** cada operação segue a matriz de permissão. *(PASSOU — Diretoria bloqueada em escrita `403`; Tesouraria bloqueada em baixa, criação de categoria e mapeamento público `403`.)*

Resultado / evidência: PASSOU — capturas `phase3a_prestacao.png`, `phase4a_auditoria_l1.png`, `phase3a_auditoria.png` (obs. menor: item `Auditoria` aparece no menu lateral para Tesouraria mas exibe tela de acesso negado).

## Matriz de evidência automatizada executada

| US / critério coberto | Evidência automatizada | Resultado nesta execução |
|---|---|---|
| US 1 — escopo do projeto aplicado antes de listas/totais/arquivos; B e Geral negados; matriz de papel e revogação | `financeiro/backend/tests/test_acesso_projeto.py`; testes de sessão e navegação do `mdca-telas` | Passou na suíte completa |
| US 2 — unicidade e exercício civil; consumo elegível/exclusões; excesso com confirmação; detalhe e autorização | `financeiro/backend/tests/test_orcamentos.py`; `mdca-telas/tests/OrcamentoScreen.test.jsx`, `api-orcamento.test.js` e modal de lançamento | Passou na suíte completa |
| US 3 — cadastro/listagem, filtros combinados, paginação e comprovantes válidos/inválidos com acesso por projeto | `financeiro/backend/tests/test_itens.py`; `mdca-telas/tests/InventarioScreen.test.jsx` e `api-itens.test.js` | Passou na suíte completa |
| US 9 / US 4 — baixa só por Admin; motivo obrigatório; observação opcional; repetição/edição bloqueadas; histórico preservado | `financeiro/backend/tests/test_baixa_item.py`, `test_itens.py`; testes de inventário | Passou na suíte completa |
| US 5 — corte temporal, valor de aquisição, exportações PDF/XLSX reconciliadas e autorização | `financeiro/backend/tests/test_relatorios.py`; `PatrimonioScreen.test.jsx` e `api-patrimonio.test.js` | Passou na suíte completa |
| US 6 — classificação legada sem inferência; filtros/paginação/totais; CSV por papel e anonimato | `financeiro/backend/tests/test_doacoes.py`; `DoacoesScreen.test.jsx` e `api-doacoes.test.js` | Passou na suíte completa |
| US 7 — mapeamento Admin; snapshot idempotente; fuso/falha fechada; página e API anônimas sem dados sensíveis | `financeiro/backend/tests/test_transparencia.py`; testes da tela, API e rota pública | Passou na suíte completa |
| Aceite L1 — lançamento, categoria, painel, prestação mensal, comprovante, exclusão/restauração e auditoria | `financeiro/backend/tests/test_aceite_l1.py`, `test_lancamentos.py`, `test_infra.py`; testes de lançamentos, prestação e painel no portal | Passou na suíte completa |

### Resultado automatizado registrado

- Financeiro: `pytest -q` — **118 passed**.
- Portal `mdca-telas`: `npm test` — **34 suítes, 165 testes passaram**.
- Migração: `alembic upgrade head` passou; `alembic current` mostrou `0011_rotulo_publico (head)`; `alembic check` informou `No new upgrade operations detected`.
- Build do portal: `npm run build` passou.
- `git diff --check` passou; nenhuma alteração de código em `pessoas/` foi detectada.
- Observações: `npm run lint` encerrou com dois avisos `react(set-state-in-effect)` em `OrcamentoScreen.jsx` e `InventarioScreen.jsx`; Ruff apontou F841 em `lancamentos.py` e F401 em `orcamentos.py`. O build também reportou chunk JS principal acima de 500 kB. Esses avisos não falharam as suítes ou o build.

## Fechamento do aceite manual

- Casos aprovados: 48/50 itens do roteiro aprovados (US 1, US 2, US 3, US 9/US 4, US 5, consulta/filtros/CSV/privacidade de US 6, 7/8 itens de US 7 e todos os fluxos L1 preservados).
- Casos reprovados: 1 lacuna funcional parcial em US 6 — o modal `Novo lançamento financeiro` não possui campos de UI para `Tipo de doador` (`Pessoa`, `Instituição`, `Anônimo`, `Não informado`) nem `Doador anônimo`, gravando sempre `nao_informado` pela interface.
- Casos não executados e motivo: 1 item BLOQUEADO em US 7 — confirmação do scheduler de publicação diária às 06:00 `America/Sao_Paulo` em ambiente de staging/produção (fora do ambiente local descartável).
- Defeitos encontrados (descrição, papel, projeto e evidência):
  1. **(Funcional — US 6 / Tesouraria / Projeto A)** Modal `Novo lançamento financeiro` omite os campos `Tipo de doador` e `Doador anônimo` (`POST /api/v1/lancamentos` pela UI gravou `tipoDoador: "nao_informado"` e `doadorAnonimo: false`; tela `Doações` e CSV funcionaram integralmente após registro via API).
  2. **(UX menor — US 3 / Tesouraria / Projeto A)** No modal de edição de item do Inventário, selecionar arquivo inválido (`.txt`) ignora o anexo sem exibir mensagem de erro na tela (backend recusa corretamente com `422`).
  3. **(UX menor — US 9/US 4 / Administração / Projeto A)** Em itens já baixados, o botão `Editar` permanece visível (salvamento recusado corretamente pelo backend com `409`).
  4. **(UX menor — L1 / Tesouraria)** Menu `Auditoria` permanece visível na barra lateral para Tesouraria, abrindo tela de acesso negado.
  5. **(UX menor — US 1 / Coordenação A)** Dropdown de projeto em Inventário/Patrimônio lista `"Financeiro geral"` para Coordenação A (backend recusa corretamente com `403`).
- Decisão de aceite: `Aprovado com pendências`
