# Refatoração do `mdca-telas` e rotina de testes

Este documento registra o que já foi separado do protótipo React e como verificar cada mudança daqui em diante. O [plano de modularização](PLANO_MODULARIZACAO.md) descreve as etapas. O protótipo continua usando dados locais; esta refatoração não integra APIs nem altera o servidor.

## Estado atual

| Etapa | Mudança | Commit |
| --- | --- | --- |
| 1 | Tokens visuais e funções comuns de data, formatação e CSV extraídos para `src/design/` e `src/lib/`. | `c6af025` |
| 2 | Dados de demonstração separados por área em `src/demo/`. | `69f4ad3` |
| 3 | Tabela, modal, navegação e outros controles reutilizáveis extraídos para `src/components/`. | `3cb0f65` |
| Testes iniciais | Jest e Testing Library configurados; testes para datas, tabela, modal e navegação. | `f21a823` |

As próximas etapas separam as telas e regras de cada área em `src/features/` e, ao final, reduzem `App.jsx` à composição da aplicação. Psicologia, calendário e fichas também fazem parte desse trabalho. A divisão futura em aplicações de gestão e financeiro deve ser decidida depois que essas fronteiras estiverem claras.

## Regra para cada mudança

**Sempre construir ou atualizar uma rotina de testes para a funcionalidade nova e para a funcionalidade antiga que estiver sendo movida, reutilizada ou alterada.** Uma extração de código também precisa de verificação: o comportamento anterior deve continuar funcionando.

1. Antes de alterar, anotar o comportamento existente e os fluxos afetados. Se houver um defeito conhecido, registrá-lo para não confundi-lo com uma regressão.
2. Criar ou ajustar testes que exercitem os resultados observáveis. Usar testes unitários para funções puras; testes de componentes para interações; e testes de fluxo quando a mudança atravessar telas ou estados. Incluir casos relevantes de erro e limites.
3. Rodar a suíte existente e os testes novos. Depois, rodar lint e build. Corrigir falhas causadas pela mudança antes de concluir a etapa.
4. Percorrer manualmente no navegador os fluxos afetados, incluindo o portal correspondente e fluxos compartilhados. Até que haja testes automatizados para esses percursos, registrar o resultado manual.
5. Registrar na tabela desta página o que foi verificado, com comandos, resultado e limitações. Referenciar o registro no PR quando houver um. Se algo quebrar no futuro, esse histórico ajuda a identificar em qual etapa o comportamento mudou.

Os testes devem proteger o comportamento, sem apenas reproduzir a implementação interna. Uma alteração intencional de comportamento deve ser descrita separadamente da refatoração.

## Comandos de verificação

Executar dentro de `mdca-telas/`, após `npm ci` quando as dependências ainda não estiverem instaladas:

```bash
npm test
npm run lint
npm run build
```

Para verificar visualmente, executar `npm run dev` e percorrer os fluxos afetados. O [README](README.md) contém contas de demonstração e um roteiro inicial. O build e o lint não substituem os testes de comportamento; os testes automatizados atuais ainda não cobrem todos os fluxos dos três portais.

## Registro das verificações

Adicionar uma linha a cada etapa ou PR. Referenciar o commit ou PR e descrever os fluxos específicos; evitar apenas “testado”.

| Etapa / referência | Comportamento novo ou movido | Testes automatizados e resultado | Fluxos manuais e resultado | Pendências |
| --- | --- | --- | --- | --- |
| `f21a823` | Base inicial de testes após a extração de componentes. | Testes de datas, tabela, modal e navegação; lint e build aprovados na verificação da etapa. | Navegação pelos três portais verificada na etapa 3. | Ainda faltam testes dos fluxos completos de cada área. |

Na próxima linha, preencher: referência da etapa; função ou tela e comportamento esperado; comandos, casos cobertos e resultado; caminho percorrido no navegador e resultado; lacunas ou defeitos conhecidos.

## Prioridades de teste nas próximas etapas

- **Financeiro:** criação e edição de lançamentos, filtros, totais, gráficos e prestação de contas com dados locais.
- **Gestão:** projetos, pessoas, equipe, solicitações e suas mudanças de estado.
- **Psicologia, fichas e calendário:** seleção de modelos, preenchimento, atendimentos e eventos.
- **Composição final:** login de demonstração, troca de portal, permissões, criação, edição e exclusão sem perda de estado inesperada.

Quando uma dessas áreas for movida, criar os testes correspondentes na mesma etapa da refatoração. Guardar as falhas e correções no registro acima para permitir rastrear regressões.
