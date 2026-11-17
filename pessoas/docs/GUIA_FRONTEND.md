# Guia do frontend — módulo Pessoas

Para quem vai implementar tela neste projeto. Explica **onde cada tipo de arquivo mora**, **como adicionar uma tela nova** (com um exemplo inteiro, de copiar) e **o que nunca pode entrar**, porque aqui se lida com dado de criança e adolescente.

Leia antes: [`../CLAUDE.md`](../CLAUDE.md) (regras do módulo) e [`PADROES_TECNICOS.md`](./PADROES_TECNICOS.md) §1 (stack) e §2 (contrato de API).

---

## 1. Estado atual

O esqueleto **já está no ar e verificado** (`npm run lint && npm test && npm run build`, os três limpos). O que existe hoje:

| Já pronto | Onde |
|---|---|
| Vite + React + TypeScript + Tailwind configurados | `frontend/` (raiz) |
| Tokens de design da MDCA 1.0 | `src/index.css` |
| Cliente HTTP com Bearer, envelope de erro e tratamento de 401 | `src/api/cliente.ts` |
| Sessão, papéis e rota protegida | `src/auth/` |
| Roteamento com carregamento sob demanda | `src/rotas.tsx` |
| **Tela de login** | `src/pages/login/` |
| **Design system portado** (13 componentes + CSS) | `src/components/ui/`, `src/estilos/` |
| **Casca**: barra lateral, topo, tema, densidade | `src/components/layout/` |
| **Telas de Projetos, Pessoas e acessos, Painel e Perfil** | `src/pages/` |
| 16 testes, incluindo a trava contra dado mockado | `src/testes/`, `*.test.tsx` |

O que **não** existe: as telas cujas tabelas ainda não foram criadas no banco (atendimentos, solicitações de acesso) — ver a seção 5.

Para rodar: [`../frontend/README.md`](../frontend/README.md).

> **O backend ainda não tem as rotas de autenticação** (Fase 3 da spec 001). O login exibe erro de rede até `POST /api/v1/auth/login` existir. Isso não impede começar: as telas se constroem contra o contrato de API, que já está definido.

### O endereço do sistema publicado

**`https://projeto-gestao-mdca.pages.dev`** — frontend. O backend é `https://projeto-gestao-mdca.onrender.com`.

Não use o endereço com hash que a Cloudflare mostra depois de cada deploy (`cbd9858f.projeto-gestao-mdca.pages.dev`): ele serve o mesmo arquivo, mas é outra origem, e o CORS do backend recusa. O sintoma é "Não foi possível falar com o servidor", que parece backend caído e não é.

Contas de teste: `<conta>@seed.mdca.example`, listadas em `backend/seeds/dados.py`. A senha é a que o seed sorteou quando foi rodado — peça a quem rodou.

### De onde vêm os dados

**Do banco, nunca de uma lista no frontend.** O banco de desenvolvimento já tem dados fictícios: 8 usuários cobrindo os quatro papéis (um deles desativado), 24 projetos, 19 ciclos em três anos com renovação encadeada, 25 dias de atividade e a trilha de auditoria correspondente. São 24 projetos de propósito: passa dos 20 da página padrão, então a paginação aparece na tela em vez de só existir no contrato.

Para popular um banco local:

```bash
cd pessoas/backend
python -m seeds.dados_ficticios --senha "uma-senha-local-qualquer"
python -m seeds.dados_ficticios --conferir     # só conta o que já existe
```

O catálogo está em `backend/seeds/dados.py` — precisa de mais um projeto ou mais um usuário para testar um caso de tela? **Acrescente lá**, num PR, e rode o seed de novo (ele é idempotente). Não crie array de dados dentro de um componente: é exatamente o que estamos evitando ao não importar o protótipo em bloco.

As contas de teste são `<conta>@seed.mdca.example` (`.example` é um TLD reservado, não existe e não recebe e-mail). A senha é sorteada a cada execução e impressa uma vez — não fica gravada em lugar nenhum.

---

## 2. Onde cada tipo de arquivo mora

```
pessoas/frontend/
├── index.html                  # carrega as fontes; raramente se mexe
├── vite.config.ts              # build, alias @/ e config do Vitest
├── eslint.config.js            # inclui as regras de SEGURANÇA do projeto
├── .env.example                # só variáveis VITE_* — nunca segredo
└── src/
    ├── main.tsx                # ponto de entrada: provedores (Query, Sessão)
    ├── rotas.tsx               # ★ mapa de rotas — toda tela nova passa por aqui
    ├── index.css               # ★ tokens de design (cor, fonte, espaço, raio)
    │
    ├── api/                    # ★ TUDO que fala com o backend
    │   ├── cliente.ts          #   fetch + Bearer + erro + 401. Não duplique.
    │   └── sessao.ts           #   um arquivo por recurso: login/eu
    │
    ├── auth/                   # sessão, papéis, proteção de rota
    │   ├── SessaoContext.tsx
    │   ├── useSessao.ts
    │   └── RotaProtegida.tsx
    │
    ├── estilos/                # ★ CSS do design system (copiado — não editar)
    ├── components/
    │   ├── ui/                 # ★ design system em TSX; importe de @/components/ui
    │   └── layout/             # casca: Sidebar, Topbar, Layout, avisos
    ├── hooks/                  # hooks compartilhados que NÃO chamam API
    ├── navegacao.ts            # ★ itens da barra lateral e títulos de rota
    ├── pages/                  # ★ uma pasta por rota
    │   ├── login/  painel/  projetos/  pessoas/  configuracoes/
    ├── types/                  # tipos espelhando os schemas do backend
    └── testes/                 # setup.ts e o helper renderizar()
```

Regra de bolso para decidir onde pôr um arquivo:

| Pergunta | Resposta |
|---|---|
| Fala com o backend? | `api/<recurso>.ts` |
| É um tipo que descreve dado da API? | `types/<recurso>.ts` |
| É uma tela com rota própria? | `pages/<tela>/<Nome>Page.tsx` |
| É um pedaço só desta tela? | na mesma pasta da tela |
| Duas telas já usam? | promova para `components/` |
| É lógica reaproveitável sem API? | `hooks/` |
| Na dúvida? | deixe **junto da tela**. Promover depois é barato; desfazer abstração errada é caro. |

**Nomes** (PADROES §3): componente e tipo em `PascalCase`; variável e função em `camelCase`; nome de domínio em português (`crianca`, `dataNascimento`), nome técnico em inglês.

---

## 3. A tela de login é compartilhada

**Decisão:** a tela de login mora em **`pessoas/frontend/src/pages/login/LoginPage.tsx`**, e é a única do sistema — o portal do financeiro usa esta mesma tela e este mesmo token.

**Por quê:** autenticação é dado do módulo `pessoas`. As tabelas `usuario`, `papel` e `usuario_papel` estão no schema `pessoas` (spec 001), e é o backend deste módulo que emite o token. Uma segunda tela de login no financeiro significaria uma segunda tabela de usuário, duas senhas por pessoa e duas rotações de credencial — exatamente o que o [`CONTRATO-PROJETO-CICLO.md`](../../CONTRATO-PROJETO-CICLO.md) existe para evitar.

**O que já está resolvido nela:** validação com Zod, mensagem de erro que não revela se o e-mail existe, aviso de rate limit (429), `autocomplete` correto, foco visível, e nenhuma verificação de senha no navegador.

**O que ainda precisa ser combinado com o time do financeiro** (não dá para decidir de um lado só):

1. **Onde a tela é servida.** Duas opções: (a) cada time publica seu app e o login vive no nosso domínio, redirecionando de volta; (b) um app só com rotas por módulo. A recomendação registrada é **(a)** — mantém a independência de deploy que os dois times já têm no backend.
2. **Como o token chega ao app deles** na opção (a).
3. **Se o portal financeiro usa `papel` do nosso schema** ou tem lista de papéis própria.

Enquanto isso não fecha, a tela funciona inteira do nosso lado. Nada trava.

---

## 4. Adicionando uma tela nova

Exemplo real e completo: a listagem de **projetos** (spec 002). Copie o formato.

### Passo 0 — antes de abrir o editor

- A spec existe e foi aprovada? (`specs/NNN-*/spec.md`)
- Quais papéis veem esta tela? Use só os de [`PERSONAS.md`](./PERSONAS.md).
- O endpoint existe em `backend/app/routers/`? Se não, avise antes de começar.
- Tem exclusão? RN01/RN13: não se exclui pessoa, se desativa.
- Tem exportação de dado de criança? Precisa estar na spec e passar pelo backend (RN09, auditoria).

### Passo 1 — o tipo (`src/types/projeto.ts`)

Espelha o schema Pydantic do backend. Se divergir, o erro aparece na compilação, não em produção.

```ts
export const TIPOS_DE_PROJETO = ["edital_externo", "projeto_da_casa", "a_definir"] as const;
export type TipoDeProjeto = (typeof TIPOS_DE_PROJETO)[number];

export interface Projeto {
  id: number;
  nome: string;
  tipo: TipoDeProjeto;
  eixoAtuacaoId: number;
  descricao: string | null;
  ativo: boolean;
  /** UTC ISO 8601 — converta para o fuso do usuário só na hora de exibir. */
  criadoEm: string;
}
```

### Passo 2 — o acesso à API (`src/api/projetos.ts`)

Um arquivo por recurso, exportando **hooks** — nunca Promise crua, senão cada tela reinventa loading e erro.

```ts
import { useQuery } from "@tanstack/react-query";
import { query, requisitar } from "@/api/cliente";
import type { Pagina, ParametrosDePagina } from "@/types/api";
import type { Projeto } from "@/types/projeto";

/** Chave de cache: sempre um array começando pelo nome do recurso. */
export const chaveProjetos = (parametros: ParametrosDePagina) =>
  ["projetos", parametros] as const;

export function useProjetos(parametros: ParametrosDePagina = {}) {
  return useQuery({
    queryKey: chaveProjetos(parametros),
    queryFn: () => requisitar<Pagina<Projeto>>(`/projetos${query({ ...parametros })}`),
  });
}
```

Para escrita, o padrão é `useMutation` + invalidar o cache:

```ts
export function useDesativarProjeto() {
  const cliente = useQueryClient();
  return useMutation({
    // RN01: desativar é PATCH de status. Nunca DELETE.
    mutationFn: (id: number) =>
      requisitar<Projeto>(`/projetos/${id}`, { metodo: "PATCH", corpo: { ativo: false } }),
    onSuccess: () => cliente.invalidateQueries({ queryKey: ["projetos"] }),
  });
}
```

### Passo 3 — a tela (`src/pages/projetos/ProjetosPage.tsx`)

A tela **não sabe o que é HTTP**. Ela consome o hook e trata três estados: carregando, erro, vazio.

```tsx
import { useProjetos } from "@/api/projetos";
import { ErroDaApi } from "@/types/api";

export default function ProjetosPage() {
  const { data, isPending, error } = useProjetos({ pagina: 1, tamanho: 20 });

  if (isPending) return <p className="p-6 text-neutro-500">Carregando…</p>;

  if (error) {
    const semPermissao = error instanceof ErroDaApi && error.semPermissao;
    return (
      <p role="alert" className="m-6 rounded-r2 bg-perigo-fundo p-4 text-perigo">
        {semPermissao ? "Você não tem acesso a esta lista." : "Não foi possível carregar."}
      </p>
    );
  }

  if (data.itens.length === 0)
    return <p className="p-6 text-neutro-500">Nenhum projeto cadastrado ainda.</p>;

  return (
    <main className="p-6">
      <h1 className="font-titulo text-t1">Projetos</h1>
      <ul className="mt-4 divide-y divide-neutro-100">
        {data.itens.map((projeto) => (
          <li key={projeto.id} className="py-3">
            <span className="text-destaque">{projeto.nome}</span>
            {!projeto.ativo && <span className="ml-2 text-legenda text-neutro-500">inativo</span>}
          </li>
        ))}
      </ul>
      <p className="mt-4 text-legenda text-neutro-500">{data.total} projetos</p>
    </main>
  );
}
```

Só tokens: `text-t1`, `bg-perigo-fundo`, `text-neutro-500`. Nenhum `#hex`, nenhum `style={{}}`.

### Passo 4 — a rota (`src/rotas.tsx`)

```tsx
const ProjetosPage = lazy(() => import("@/pages/projetos/ProjetosPage"));

// dentro de children da <RotaProtegida>:
{ path: "/projetos", element: <ProjetosPage /> },
```

Restrita a papel — lembrando que isto **só esconde a navegação**, quem autoriza é o backend:

```tsx
{
  element: <RotaProtegida papeis={["coordenacao", "admin"]} />,
  children: [{ path: "/projetos", element: <ProjetosPage /> }],
},
```

### Passo 5 — o teste (`src/pages/projetos/ProjetosPage.test.tsx`)

Use sempre o helper `renderizar()`, que monta os mesmos provedores do app real.

```tsx
import { afterEach, describe, expect, it, vi } from "vitest";
import { screen } from "@testing-library/react";
import { renderizar } from "@/testes/render";
import ProjetosPage from "@/pages/projetos/ProjetosPage";

afterEach(() => vi.restoreAllMocks());

function api(status: number, corpo: unknown) {
  vi.spyOn(globalThis, "fetch").mockResolvedValue(
    new Response(JSON.stringify(corpo), { status, headers: { "Content-Type": "application/json" } }),
  );
}

describe("ProjetosPage", () => {
  it("lista os projetos devolvidos pela API", async () => {
    api(200, {
      itens: [{ id: 1, nome: "Reforço escolar", tipo: "projeto_da_casa", eixoAtuacaoId: 1, descricao: null, ativo: true, criadoEm: "2026-02-02T00:00:00Z" }],
      total: 1, pagina: 1, tamanho: 20,
    });

    renderizar(<ProjetosPage />);
    expect(await screen.findByText("Reforço escolar")).toBeInTheDocument();
  });

  it("explica o 403 em vez de mostrar tela quebrada", async () => {
    api(403, { erro: { codigo: "sem_permissao", mensagem: "papel insuficiente" } });

    renderizar(<ProjetosPage />);
    expect(await screen.findByRole("alert")).toHaveTextContent("Você não tem acesso");
  });
});
```

**Teste obrigatório** (PADROES §7): todo caminho de RBAC negado e todo caminho "desativa, não exclui".

### Passo 6 — fechar

```bash
npm run lint && npm test && npm run build
```

PR: branch `feat/pessoas/002-tela-projetos`, título `[002] Tela de projetos`, descrição listando os critérios de aceite da spec atendidos.

---

## 5. O design system vem do repositório do financeiro

Em 2026-09-29 o time do financeiro refatorou o protótipo: o arquivo único de 1788 linhas virou `design-system/`, `portals/`, `shell/` e `lib/`, com tokens semânticos e tema claro/escuro. A partir daí, **não reescrevemos mais o visual deles** — consumimos.

| Arquivo nosso | Vem de | Pode editar? |
|---|---|---|
| `src/estilos/tokens.css` | `design-system/tokens.css` | **Não** |
| `src/estilos/componentes.css` | `design-system/components.css` | **Não** |
| `src/estilos/shell.css` | `shell/shell.css` | **Não** |
| `src/estilos/nosso.css` | nosso | Sim |

Mudança de identidade visual é PR no repositório deles, e depois um `cp` para cá. Se você precisa de uma classe que não existe, ela vai em `nosso.css` usando os tokens deles — nunca com cor ou espaçamento literal. Se virar padrão para os dois portais, proponha lá.

Os componentes React foram portados para TypeScript em `src/components/ui/`, com o mesmo barril de importação do original: importe de `@/components/ui`, nunca do arquivo individual.

### O que foi mudado de propósito ao portar

| Componente | Mudança | Por quê |
|---|---|---|
| `DataTable` | **Sem botão de exportar CSV** | O original montava o arquivo no navegador. Exportar dado pessoal precisa passar pelo backend para ser auditado (RN09); na tela de atendimentos seria conteúdo psicossocial saindo sem rastro (RN08) |
| `DataTable` | Estado de busca/ordenação/filtro em `useSearchParams` | Mesma ideia do original (link compartilhável), mas integrado ao React Router em vez do hash |
| `Topbar` | **Sem busca global** | Buscar exige um endpoint de busca que não existe. Caixa de busca que não busca é pior que nenhuma |
| `PessoasScreen` | "Excluir" virou **"Revogar acesso"** | RN01/RN13: ninguém é excluído deste sistema |
| `Tag` | `STATUS_META` do financeiro virou `status.ts` do nosso domínio | Os status de lá eram Pago, Aguardando NF, Vencido |
| tema/densidade | Continuam em `localStorage`, via `usePreferencia` | Única exceção autorizada: não é dado pessoal nem token. Qualquer outro uso segue barrado pelo ESLint |

### O que ainda NÃO foi portado, e o que falta para cada um

Não é esquecimento: **tela sem tabela no banco não tem o que ler**, e este projeto não coloca dado de exemplo no frontend para disfarçar.

| Tela do protótipo | Falta |
|---|---|
| Atendimentos (psicologia) | Spec + tabela `atendimento` + rotas. É conteúdo RN08: a spec precisa definir quem vê o quê antes de existir tela |
| Solicitações de acesso | Spec + tabela. O fluxo de pedir acesso não está descrito em nenhuma spec aprovada |
| Painel administrativo completo | Depende das duas acima |
| Lançamentos, prestação de contas, painel financeiro | **São do outro módulo.** Não vêm para cá — ver `CONTRATO-PROJETO-CICLO.md` |
| Troca de senha em Configurações | Endpoint da spec 001 (Fase 3) |

---

## 6. Trazendo componente novo do protótipo

O protótipo do time do financeiro (`github.com/GabrielVieira005/MDCA`, pasta `mdca-telas`) é **referência visual**, não código para copiar em bloco. São 1788 linhas num arquivo, em JavaScript, sem backend, com lista de usuários e senha em texto puro.

Rode-o ao lado (`npm run dev` lá dentro) e porte **um componente por PR**, nesta checagem:

- [ ] Virou `.tsx` com props tipadas (nada de `any`).
- [ ] Estilos inline → tokens do `index.css`. A cor `#2E7D32` é `bg-verde-500`; `sp.s4` é `p-4`; `radius.r2` é `rounded-r2`.
- [ ] **Todo dado saiu**: o componente não conhece projeto, usuário nem lançamento — recebe por props.
- [ ] **Toda regra de negócio saiu**: soma, filtro de permissão, cálculo de saldo. Se a tela precisa de um número, ele vem da API.
- [ ] Rótulo e mensagem em português, como no protótipo.
- [ ] Tem teste.

**Nunca porte**: `CONTAS_INICIAIS` (senha `"mdca"` em texto puro), a comparação de senha do `LoginScreen`, o `trocarSenha` que altera objeto em memória, o botão "Excluir" de pessoa (RN01) e o botão de exportar CSV da tela de atendimentos (dado psicossocial saindo sem auditoria — RN08/RN09).

Ordem sugerida, do mais barato ao mais caro: tokens (feito) → `Button`, `Field`, `Card`, `Tag` → `Modal`, `Toast` → layout (sidebar/topbar) → `DataTable` (o mais denso, ~190 linhas: ordenação, busca, filtro, seleção e export).

---

## 7. As regras de segurança, e o porquê de cada uma

Não são preferência de estilo. Algumas o ESLint cobra sozinho; todas valem em review.

| Regra | Por quê |
|---|---|
| `fetch` só em `api/cliente.ts` | Fora dele a chamada não manda `Bearer`, não trata 401 e não desembrulha o erro — e cada tela erra de um jeito |
| Nada em `localStorage`/`sessionStorage` *(ESLint)* | Um XSS lê tudo e passa a agir como o usuário, inclusive num perfil `psicologo` (RN08) |
| Sem `console.log` *(ESLint)* | Despeja dado de criança no DevTools e em coletores de log do navegador — constituição §1 |
| Autorização é do backend | Esconder botão não protege rota. `temPapel()` só evita mostrar uma tela que daria 403 |
| Sem `DELETE` de pessoa | RN01/RN13: nunca se exclui, se desativa com data e motivo |
| Só dado fictício | Dado real da MDCA não entra em teste, fixture, seed nem screenshot |
| Erro de login sempre igual | Diferenciar "e-mail não existe" de "senha errada" transforma o login numa consulta de quem trabalha na ONG |
| Datas em UTC vindas da API | Converter no frontend evita o clássico "a presença de ontem apareceu em outro dia" |

---

## 8. Perguntas em aberto

Anotadas aqui para não virarem suposição no código:

1. **Onde a tela de login é servida** e como o token chega ao portal do financeiro (seção 3) — decisão dos dois times.
2. **Layout pós-login**: o protótipo tem sidebar com três portais. Como fica quando o financeiro é outro app? Depende da 1.
3. **Sessão sobreviver ao reload** depende de o backend oferecer cookie `httpOnly` de refresh. Até lá, F5 exige login de novo — decidido, não esquecido.
4. **Papel de Administrativo/RH** ainda não existe em `PERSONAS.md` (EP-13). Tela de RH espera essa definição.
