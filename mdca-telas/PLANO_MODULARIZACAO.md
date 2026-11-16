# Modularização de `mdca-telas`

Este diretório é um protótipo com dados locais. A modularização abaixo preserva as telas e os fluxos existentes; não conecta APIs nem altera os backends. O trabalho parte da branch `codex/integrar-front-financeiro`, que trouxe o protótipo para uma branch baseada em `main`.

## Fronteiras

- `src/design/`: paletas, tipografia e demais tokens visuais.
- `src/lib/`: funções de data, formatação, exportação e outras operações independentes de React.
- `src/demo/`: dados fictícios e catálogos usados somente pelo protótipo.
- `src/components/`: controles visuais e estrutura de navegação sem regra de domínio.
- `src/features/financeiro/`: painel, lançamentos e prestação de contas.
- `src/features/gestao/`: projetos, pessoas, equipe e solicitações.
- `src/features/psicologia/`: atendimentos e fichas.
- `src/features/calendario/`: eventos e calendário usados pelos portais.
- `src/app/`: composição dos portais, navegação e estado compartilhado estritamente necessário.

Uma função ou componente só vai para `components/` ou `lib/` se for realmente independente do assunto da tela. Regras de lançamentos continuam em `financeiro/`, e regras de pessoas continuam em `gestao/` ou `psicologia/`.

## Sequência de PRs

| Etapa | Mudança principal | Critério de revisão |
| --- | --- | --- |
| 1 | Mover tokens visuais e funções de data, formatação e CSV para módulos próprios. | Nenhuma mudança intencional de comportamento; build e lint limpos. |
| 2 | Mover dados fictícios e listas de opções para `demo/`, separados por assunto. | Valores e fluxos de demonstração preservados. |
| 3 | Extrair controles reutilizáveis, tabela, modais e estrutura de navegação para `components/`. | Mesmas propriedades e interações nas três áreas. |
| 4 | Extrair telas e formulários financeiros para `features/financeiro/`. | Lançamentos, filtros, gráficos e prestação de contas continuam funcionando com os dados locais. |
| 5 | Extrair projetos, equipe, pessoas e solicitações para `features/gestao/`. | Gestão continua funcionando com os dados locais. |
| 6 | Extrair atendimentos, fichas, calendário e configurações para módulos próprios. | Fluxos dos três portais continuam navegáveis. |
| 7 | Reduzir `App.jsx` à composição da aplicação e separar o estado/navegação sem duplicar fontes de verdade. | Login, troca de portal, criação, edição e exclusão preservados. |

Esta é uma estimativa de **sete PRs de modularização**, além do PR que importa o protótipo. Se uma etapa ficar grande demais para revisar, deve ser subdividida; não se deve combinar refatoração com integração de API.

Enquanto o PR de importação não entrar em `main`, o primeiro PR de modularização deve ter `codex/integrar-front-financeiro` como base. Os seguintes podem ser empilhados sobre o anterior. Depois que a importação for aceita, as branches devem ser atualizadas sobre `main`; se a importação for incorporada por squash, será necessário rebasear para não repetir os 23 arquivos no diff.

## Verificação por etapa

1. Comparar o diff com a etapa anterior e confirmar que só `mdca-telas/` mudou.
2. Rodar `npm run lint` e `npm run build` dentro de `mdca-telas/`.
3. Quando uma tela ou estado for movido, percorrer os fluxos afetados no navegador.
4. Documentar qualquer mudança de comportamento em PR separado.
