import { vi } from "vitest";
import { render } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useEffect, type ReactElement, type ReactNode } from "react";
import { ProvedorDeSessao } from "@/auth/SessaoContext";
import { useSessao } from "@/auth/useSessao";
import type { Papel, Permissoes, UsuarioLogado } from "@/types/sessao";

/**
 * Apoio dos testes de fichas e atendimentos: o `renderizar` comum não
 * informa `permissoes`, e estas telas decidem o que oferecer por elas.
 * Só usado em testes.
 */
export const SEM_PERMISSOES: Permissoes = {
  administrar: false,
  gerir: false,
  verEquipe: false,
  verCriancas: true,
  preencherFichas: true,
  atender: false,
  portais: [],
};

function Autenticar({ usuario, children }: { usuario: UsuarioLogado; children: ReactNode }) {
  const { entrar } = useSessao();
  useEffect(() => {
    entrar({ token: "token-de-teste", usuario });
  }, [entrar, usuario]);
  return children;
}

export function renderizarComo(
  ui: ReactElement,
  { rota = "/", papel, permissoes }: { rota?: string; papel: Papel; permissoes: Partial<Permissoes> },
) {
  const cliente = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  const usuario: UsuarioLogado = {
    id: 1,
    nome: "Fulana de Teste",
    email: "fulana@seed.mdca.example",
    papeis: [papel],
    permissoes: { ...SEM_PERMISSOES, ...permissoes },
  };
  return render(
    <QueryClientProvider client={cliente}>
      <ProvedorDeSessao>
        <MemoryRouter initialEntries={[rota]}>
          <Autenticar usuario={usuario}>{ui}</Autenticar>
        </MemoryRouter>
      </ProvedorDeSessao>
    </QueryClientProvider>,
  );
}

type Resposta = { status?: number; corpo: unknown };

/** Responde por prefixo de caminho e método; devolve o espião para conferir as chamadas. */
export function rotearApi(rotas: Record<string, Resposta>) {
  return vi.spyOn(globalThis, "fetch").mockImplementation((entrada, init) => {
    const url = new URL(String(entrada), "http://teste");
    const chave = `${init?.method ?? "GET"} ${url.pathname.replace(/^\/api\/v1/, "")}`;
    const r = rotas[chave] ?? { status: 404, corpo: { erro: { codigo: "nao_encontrado", mensagem: "x" } } };
    return Promise.resolve(
      new Response(JSON.stringify(r.corpo), { status: r.status ?? 200, headers: { "Content-Type": "application/json" } }),
    );
  });
}

/** Corpo JSON da chamada que casa com método e caminho. */
export function corpoEnviado(espiao: ReturnType<typeof rotearApi>, metodo: string, caminho: string): unknown {
  const chamada = espiao.mock.calls.find(
    ([u, i]) => (i?.method ?? "GET") === metodo && new URL(String(u), "http://teste").pathname.endsWith(caminho),
  );
  return chamada?.[1]?.body ? JSON.parse(String(chamada[1].body)) : undefined;
}
