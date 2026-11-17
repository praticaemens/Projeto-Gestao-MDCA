# Instruções para agentes de codificação — `pessoas/frontend`

Você está no frontend do módulo **pessoas**. Antes de escrever código, leia, nesta ordem:
`../../CLAUDE.md` (raiz) → `../CLAUDE.md` (módulo) → **[`../docs/GUIA_FRONTEND.md`](../docs/GUIA_FRONTEND.md)** (como adicionar tela, com exemplo completo) → `../docs/PADROES_TECNICOS.md` §1 e §2 (stack e contrato de API).

Este arquivo é a versão curta e obrigatória. O guia é a versão com exemplo.

## Antes de começar qualquer tarefa

1. **Existe spec aprovada em `../specs/` para esta tela?** Se não existe, não implemente: ofereça escrever a spec primeiro. Isso vale aqui igual ao backend (constituição §1).
2. **O endpoint que a tela consome já existe no backend?** Confira em `../backend/app/routers/`. Se não existe, diga isso antes de codificar — não invente rota, não crie mock que finge ser API.
   Os **dados** já existem: o banco de desenvolvimento é populado por `backend/seeds/dados_ficticios.py`. Precisa de mais um caso para exercitar a tela? Acrescente no catálogo (`backend/seeds/dados.py`) e rode o seed — **nunca** num `const` dentro do componente.
3. **Não invente regra de negócio.** Caso não coberto pela spec vira "Pergunta em aberto" no PR, não vira `if` no componente.

## Onde cada coisa mora

| Pasta | O que vai | O que **não** vai |
|---|---|---|
| `src/api/` | Um arquivo por recurso (`projetos.ts`, `criancas.ts`), exportando **hooks** do TanStack Query | Componente, JSX, regra de tela |
| `src/auth/` | Sessão, token, rota protegida. Único estado global do app | Qualquer outro estado global |
| `src/estilos/` | **Nada.** Três dos quatro arquivos são cópia do design system do time do financeiro | Qualquer edição nos três copiados; o que é nosso vai em `nosso.css` |
| `src/components/ui/` | Design system em TSX. Importe sempre de `@/components/ui` | `fetch`, dado, regra de domínio |
| `src/components/layout/` | Casca: Sidebar, Topbar, Layout, avisos | Tela de domínio |
| `src/components/` | Componente reutilizável por **duas ou mais** telas, sem lógica de negócio | `fetch`, chamada de API, regra de domínio |
| `src/hooks/` | Hook compartilhado que **não** fala com a API (`useDebounce`…) | Hook de API (vai em `api/`) |
| `src/pages/<tela>/` | Uma pasta por rota: a página, seus componentes locais e seus testes | Componente usado por outra tela (promova para `components/`) |
| `src/types/` | Tipos espelhando os schemas Pydantic do backend | Tipo usado por um arquivo só (deixe local) |
| `src/testes/` | `setup.ts` e o helper `renderizar()` | Testes de tela (ficam junto da tela) |

Rota nova se registra em **`src/rotas.tsx`**, e em nenhum outro lugar.

## Proibido — isto reprova o PR

- **`fetch` fora de `src/api/cliente.ts`.** Toda chamada passa por `requisitar()`; senão perde o `Bearer`, o tratamento de 401 e o desembrulho do envelope de erro.
- **`localStorage` / `sessionStorage` para qualquer coisa** — token, dado de criança, rascunho de formulário. O ESLint barra. Ver "Sessão e token" abaixo.
- **`console.log`.** O ESLint barra (`warn`/`error` são permitidos). Um `console.log(resposta)` numa tela de psicossocial despeja dado de criança no DevTools e em qualquer coletor de log do navegador — constituição §1, "nunca logar dado pessoal".
- **Conferir senha, permissão ou regra de negócio no navegador.** Esconder um botão não é autorização: quem decide é o backend, a cada requisição. `temPapel()` serve só para não mostrar uma tela que vai dar 403 de qualquer jeito.
- **`DELETE` para desativar pessoa.** RN01/RN13: criança/família/usuário nunca é excluído. É `PATCH` de status. Se você está escrevendo um botão "Excluir" sobre uma pessoa, pare e releia a spec.
- **Cor, fonte, espaçamento ou raio escritos na mão** (`#2E7D32`, `style={{ padding: 16 }}`). Use as classes e os tokens de `src/estilos/`. Classe nova vai em `nosso.css`, usando os tokens — nunca literal.
- **Editar `tokens.css`, `componentes.css` ou `shell.css`.** São cópia do design system mantido pelo time do financeiro. Mudança de identidade visual é PR lá, e depois `cp` para cá.
- **Recriar dado de exemplo no frontend.** Os dados fictícios vivem no banco (`backend/seeds/`). O teste `src/testes/semDadoMockado.test.ts` falha se aparecer arquivo de mock, senha em código ou `fetch` fora do cliente.
- **Dado real de criança em teste, seed, fixture ou screenshot.** Só dado fictício, sempre.

## Sessão e token

O token JWT fica **só em memória** (`src/api/cliente.ts`, variável `tokenAtual`). Recarregar a página derruba a sessão — isso é intencional, não é bug.

O motivo: em `localStorage`, qualquer XSS (uma dependência comprometida basta) lê o token e passa a agir como o usuário — inclusive como `psicologo`, que é o único papel que enxerga conteúdo de atendimento (RN08). O custo é precisar logar de novo após um F5. Quando o backend expuser cookie `httpOnly` de refresh, a sessão sobrevive ao reload **sem** o token ficar legível por JavaScript; até lá, fica assim. Não "resolva" isso guardando o token no navegador.

Todo `401` derruba a sessão na hora, em qualquer tela — é assim que a revogação imediata de acesso (US-04) chega ao frontend.

## Contrato de API (resumo de PADROES_TECNICOS.md §2)

- Base `/api/v1`, recursos no plural em português: `/api/v1/criancas`.
- Erro: `{ "erro": { "codigo", "mensagem", "detalhes" } }` — **reaja pelo `codigo`, nunca pela mensagem**.
- Lista: `{ "itens", "total", "pagina", "tamanho" }`, parâmetros `?pagina=&tamanho=`.
- Datas chegam em **UTC ISO 8601**. Converter para o fuso do usuário é trabalho desta camada.
- Verbos: `GET`, `POST`, `PATCH`. `DELETE` é exceção justificada na spec.

## Antes de abrir o PR

```bash
npm run lint && npm test && npm run build
```

Os três limpos. Mais: nenhum segredo no diff, teste novo para o comportamento novo, e o PR referencia a spec (`[002] Tela de projetos`). Branch: `feat/pessoas/NNN-nome`.
