---
name: tela-nova
description: Use ao criar, alterar ou revisar qualquer tela do frontend do módulo pessoas (pessoas/frontend) — "nova tela", "nova página", "nova rota", "listagem de X", "formulário de X", "trazer tela do protótipo". Faz as perguntas obrigatórias antes de codificar, define onde cada arquivo vai e cobra as regras de segurança do projeto (dados de criança).
---

# Tela nova no módulo pessoas

Este projeto guarda dados de crianças e adolescentes em situação de vulnerabilidade. As regras abaixo não são preferência de estilo: são o motivo de o projeto existir do jeito que existe.

## 1. Interrogue antes de codificar

Não escreva nada antes de ter estas respostas. Se o desenvolvedor não souber, **pare e pergunte a ele** — não escolha por conta própria.

1. **Qual spec cobre esta tela?** (`pessoas/specs/NNN-*/spec.md`). Sem spec aprovada, não há código: ofereça escrever a spec primeiro. Constituição §1.
2. **Quais papéis enxergam esta tela?** Use apenas os de `pessoas/docs/PERSONAS.md` (`admin`, `coordenacao`, `educador`, `psicologo`). Papel novo exige atualizar PERSONAS.md antes.
3. **A tela toca conteúdo psicossocial?** Se sim, RN08: só `psicologo` vê o conteúdo — nem `admin`. Nada de exportar, imprimir ou copiar esse conteúdo sem a spec dizer explicitamente que pode.
4. **Quais endpoints ela consome, e eles já existem?** Confira em `pessoas/backend/app/routers/`. Se não existem, diga isso antes de começar. Não invente rota nem crie mock que finge ser a API.
5. **Tem alguma exclusão na tela?** Se a tela apaga pessoa, matrícula ou histórico: RN01/RN13 proíbem. Vira desativação (`PATCH`), com data e motivo.
6. **Tem exportação (CSV, PDF, impressão)?** Exportar dado de criança é saída de dado pessoal: precisa estar na spec e passar pelo backend, para ser auditada (RN09). Botão de export no cliente que monta o arquivo sozinho não é auditável.

## 2. Ordem de implementação

Sempre nesta ordem — ela evita retrabalho porque cada passo tipa o seguinte:

1. `src/types/<recurso>.ts` — o tipo, espelhando o schema Pydantic do backend.
2. `src/api/<recurso>.ts` — hooks do TanStack Query chamando `requisitar()` de `src/api/cliente.ts`.
3. `src/pages/<tela>/<Nome>Page.tsx` — a tela, consumindo os hooks.
4. `src/rotas.tsx` — registre a rota (`lazy`, e dentro de `<RotaProtegida>`).
5. `src/pages/<tela>/<Nome>Page.test.tsx` — teste de tela com o helper `renderizar()`.

O exemplo completo, com código, está em `pessoas/docs/GUIA_FRONTEND.md`, seção "Adicionando uma tela nova". Siga-o literalmente na primeira vez.

## 3. Regras que reprovam o PR

- `fetch` fora de `src/api/cliente.ts`.
- `localStorage` / `sessionStorage` (o ESLint barra) — token e dado pessoal ficam em memória. Ver `pessoas/frontend/CLAUDE.md`, "Sessão e token".
- `console.log` (o ESLint barra) — vaza dado pessoal no DevTools.
- Autorização decidida no navegador. `temPapel()` só esconde elemento; quem autoriza é o backend, a cada requisição.
- Cor/fonte/espaçamento na mão. Só tokens do `src/index.css`.
- Dado real de criança em teste, fixture, seed ou screenshot. Só fictício.
- Regra de negócio inventada porque "a tela precisava de alguma coisa ali".

## 4. Trazendo componente do protótipo de telas

O protótipo do time do financeiro (`github.com/GabrielVieira005/MDCA`) é **referência visual**, não código-fonte a copiar. Ele é um arquivo único de 1788 linhas, em JavaScript, com dados em memória e senha em texto puro.

Ao portar um componente dele: converta para TypeScript com props tipadas, troque os estilos inline pelos tokens Tailwind equivalentes, e **remova qualquer dado, lista de usuários, senha ou regra de negócio** — o componente portado recebe tudo por props. Nunca copie os blocos `CONTAS_INICIAIS`, `PROJETOS_INICIAIS`, `LANCAMENTOS_INICIAIS` ou `ATENDIMENTOS_INICIAIS`.

## 5. Encerramento

```bash
cd pessoas/frontend && npm run lint && npm test && npm run build
```

Os três limpos antes de declarar pronto. Relate o que ficou de fora e qual pergunta da seção 1 ficou sem resposta — pergunta em aberto é item do PR, não suposição silenciosa.
