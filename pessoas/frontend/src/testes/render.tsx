import { vi } from "vitest";
import { render } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useEffect, type ReactElement, type ReactNode } from "react";
import { ProvedorDeSessao } from "@/auth/SessaoContext";
import { useSessao } from "@/auth/useSessao";
import type { Papel, UsuarioLogado } from "@/types/sessao";

/**
 * Helper de teste: monta o componente com os mesmos provedores do app real.
 * Use SEMPRE este, em vez do `render` do Testing Library direto — senão
 * qualquer componente que use sessão, rota ou query quebra no teste.
 */
export const USUARIO_DE_TESTE: UsuarioLogado = {
  id: 1,
  nome: "Fulana de Teste",
  email: "fulana@seed.mdca.example",
  papeis: ["coordenacao"],
};

/**
 * Faz o login antes de a tela precisar dele. O primeiro render acontece
 * sem sessao e o segundo ja com ela — por isso os testes usam `findBy*`
 * (que espera) e nao `getBy*` na primeira assercao.
 */
function Autenticar({ usuario, children }: { usuario: UsuarioLogado; children: ReactNode }) {
  const { entrar } = useSessao();
  useEffect(() => {
    entrar({ token: "token-de-teste", usuario });
  }, [entrar, usuario]);
  return children;
}

export function renderizar(
  ui: ReactElement,
  { rota = "/", papeis }: { rota?: string; papeis?: Papel[] } = {},
) {
  const cliente = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });

  const conteudo = papeis ? (
    <Autenticar usuario={{ ...USUARIO_DE_TESTE, papeis }}>{ui}</Autenticar>
  ) : (
    ui
  );

  return render(
    <QueryClientProvider client={cliente}>
      <ProvedorDeSessao>
        <MemoryRouter initialEntries={[rota]}>{conteudo}</MemoryRouter>
      </ProvedorDeSessao>
    </QueryClientProvider>,
  );
}

/** Responde a próxima chamada de rede com este status e corpo. */
export function responderApi(status: number, corpo: unknown) {
  return vi.spyOn(globalThis, "fetch").mockResolvedValue(
    new Response(JSON.stringify(corpo), {
      status,
      headers: { "Content-Type": "application/json" },
    }),
  );
}

export function pagina<T>(itens: T[]) {
  return { itens, total: itens.length, pagina: 1, tamanho: 100 };
}

/** Responde cada chamada pela URL: o primeiro trecho que casar vence. */
export function responderPorRota(rotas: Record<string, { status?: number; corpo: unknown }>) {
  const naoEncontrado = { status: 404, corpo: { erro: { codigo: "nao_encontrado", mensagem: "x" } } };
  return vi.spyOn(globalThis, "fetch").mockImplementation((entrada) => {
    const url = String(entrada instanceof Request ? entrada.url : entrada);
    const chave = Object.keys(rotas).find((trecho) => url.includes(trecho));
    const { status = 200, corpo } = chave ? rotas[chave]! : naoEncontrado;
    return Promise.resolve(
      new Response(JSON.stringify(corpo), {
        status,
        headers: { "Content-Type": "application/json" },
      }),
    );
  });
}
