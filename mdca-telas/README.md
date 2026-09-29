# MDCA — Telas da plataforma (protótipo em React)

Protótipo navegável dos três portais da plataforma MDCA — **Financeiro**, **Administrativo** e **Psicologia** — implementado a partir do documento *Identidade visual e sistema de design v1.0 · setembro 2026*.

Sem backend: todos os dados vivem em memória durante a sessão. Recarregar a página zera tudo para o estado inicial.

## Como rodar

Pré-requisito: [Node.js](https://nodejs.org/) 18 ou mais recente.

```bash
npm install
npm run dev
```

O terminal mostra o endereço (normalmente `http://localhost:5173`).

Scripts disponíveis:

| Comando            | O que faz                                  |
|--------------------|--------------------------------------------|
| `npm run dev`      | Servidor de desenvolvimento com hot reload |
| `npm run build`    | Build de produção em `dist/`               |
| `npm run preview`  | Serve o build para conferência             |
| `npm run lint`     | Roda o `oxlint` sobre o código             |

## Contas para teste

Senha `mdca` para todas.

| E-mail                     | Perfil                          |
|----------------------------|---------------------------------|
| `financeiro@mdca.org.br`   | Financeiro                      |
| `adm@mdca.org.br`          | Administrativo (ADM superior)   |
| `psicologia@mdca.org.br`   | Psicologia                      |
| `tiago@mdca.org.br`        | Psicologia (segunda conta)      |

## Roteiro rápido para conferir o fluxo

1. Entre com a conta de **psicologia** → *Solicitar acesso* → peça acesso ao Financeiro.
2. Saia e entre com a conta **adm** → *Solicitações de acesso* → Aprovar.
3. Saia e volte na conta de psicologia: o portal Financeiro aparece na barra lateral.
4. Entre com a conta **financeiro** → *Lançamentos* → crie um novo lançamento vinculado a um projeto.
5. Em *Projetos* → abra um projeto → veja as abas de lançamentos, pessoas e atendimentos.
6. Menu da conta (avatar) → *Configurações* → troque o tema, a densidade, o nome ou a senha.
7. Aperte `/` em qualquer tela para focar a busca global no topo.

Cada tela tem endereço próprio: dá para copiar a URL (`#/financeiro/lancamentos?lanc_q=doa%C3%A7%C3%A3o&lanc_f=Recebido`) e mandar a busca já filtrada para outro setor. Ordenação, filtro e busca vão para a URL (regra 7.3 do documento).

## Estrutura do código

```
src/
├── design-system/       biblioteca compartilhada (regra 14.3)
│   ├── tokens.css        cor, tipografia, espaço, raio, sombra, movimento
│   ├── components.css    estilos dos primitivos
│   ├── Icon.jsx          wrapper único do Phosphor Icons (regra 6)
│   ├── Logo.jsx          letreiro / monograma (regra 2 · placeholder até SVG oficial)
│   ├── Button.jsx        Button, IconButton, LinkButton (regra 7.1)
│   ├── Field.jsx         Field, Input, Select, SearchInput (regra 7.2)
│   ├── Tag.jsx           Tag de status, PerfilTag (regra 7.4)
│   ├── Card.jsx          Cartão nível 1 de elevação
│   ├── Modal.jsx         Modal com foco preso e Esc (regra 12)
│   ├── Toast.jsx         Notificação 4 s com Desfazer
│   ├── Toggle.jsx        Interruptor acessível
│   ├── EmptyState.jsx    EmptyState, RestrictedState, ErrorBanner (regra 9)
│   ├── IndicatorCard.jsx Cartão de indicador (regra 7.4)
│   ├── SidePanel.jsx     Painel lateral 480 px
│   ├── PageHeader.jsx    Cabeçalho de página
│   └── DataTable.jsx     Tabela com busca/filtro/ordenação na URL, seleção, export
├── shell/               casca do app
│   ├── Sidebar.jsx       barra lateral por portal (regra 8)
│   ├── Topbar.jsx        topo com trilha, busca global (/), tema, densidade
│   └── LoginScreen.jsx
├── portals/             telas por portal
│   ├── modals.jsx        NovoLancamento, NovaPessoa, NovoProjeto, NovoAtendimento
│   ├── ConfiguracoesScreen.jsx
│   ├── financeiro/
│   ├── administrativo/
│   └── psicologia/
├── lib/                 utilidades
│   ├── format.js         fmtBRL, exportCSV, hoje
│   ├── hooks.js          usePopoverClose, useTrapFocus, useUrlParam, usePersisted
│   ├── theme.js          useTheme (system/light/dark), useDensity
│   └── router.js         hash routing #/portal/section[/id][?params]
├── data/
│   └── seed.js          dados iniciais, NAV, PERFIS, STATUS_META
├── App.jsx              montagem das telas
└── main.jsx
```

## Governança (regra 14 do documento)

1. **Tokens antes de telas.** Cor, tipografia, espaçamento, raio, sombra e movimento vivem em `src/design-system/tokens.css`. Valor literal em código de tela é considerado defeito na revisão.
2. **Nomenclatura semântica.** Componentes usam `var(--accent-primary)`, nunca `var(--green-500)`. É o que permite o tema escuro funcionar sem reescrever componente.
3. **Biblioteca compartilhada.** Os primitivos da seção 7 do documento vivem em `src/design-system/`. Componente novo entra por decisão conjunta, não por necessidade local.
4. **Definição de pronto.** Uma tela está pronta quando tem os cinco estados da seção 9 (carregando, vazio primeiro uso, vazio filtro, erro, sucesso, sem permissão), funciona só com teclado, passa o contraste AA, responde em celular e existe nos dois temas.
5. **Este documento é versionado.** A referência é o PDF *Identidade visual MDCA v1.0*. Mudança de token ou de regra passa por lá.

## Pendências herdadas do documento

- **Vetorizar o logo (SVG).** O documento registra na seção 2 que só existem versões rasterizadas do logo. Enquanto o SVG oficial não chega, `src/design-system/Logo.jsx` desenha o letreiro "MDCA" com as quatro cores originais como marcador honesto. Basta trocar por `<img src="/logo-mdca.svg" />` quando o arquivo chegar.
- **Definir perfis de acesso.** O que cada perfil vê na barra lateral está em `src/data/seed.js` (`NAV`) — trocar depois pelo mapa oficial da coordenação.
- **Confirmar vocabulário.** "Atendimento", "rubrica" e "colaborador" seguem os termos do documento. Se a ONG usa outros, ajustar em `seed.js` e nos labels das telas — regra 13 · vocabulário fixo.
- **Relatórios em PDF e planilha.** A exportação atual é CSV (Excel abre com acento correto). PDF fica para uma próxima rodada.

## Acessibilidade

- WCAG 2.2 AA como meta (regra 12).
- Foco visível global em `2px verde-400` com `2px` de deslocamento.
- `prefers-reduced-motion` respeitado como requisito.
- `prefers-color-scheme` respeitado, com sobrescrita manual persistida em `localStorage` (chave `mdca:theme`).
- Skip link `Pular para o conteúdo` no topo.
- Foco preso em modais e painéis laterais, com Esc e clique fora fechando.
- Números em `font-variant-numeric: tabular-nums`.
