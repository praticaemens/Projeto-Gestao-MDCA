import { render } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ProvedorDeSessao } from "@/auth/SessaoContext";
import type { ReactElement } from "react";

/**
 * Helper de teste: monta o componente com os mesmos provedores do app real.
 * Use SEMPRE este, em vez do `render` do Testing Library direto — senão
 * qualquer componente que use sessão ou query quebra no teste.
 */
export function renderizar(ui: ReactElement, { rota = "/" }: { rota?: string } = {}) {
  const cliente = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });

  return render(
    <QueryClientProvider client={cliente}>
      <ProvedorDeSessao>
        <MemoryRouter initialEntries={[rota]}>{ui}</MemoryRouter>
      </ProvedorDeSessao>
    </QueryClientProvider>,
  );
}
