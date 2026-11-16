import { afterEach, describe, expect, it, vi } from "vitest";
import { screen } from "@testing-library/react";
import { pagina, renderizar, responderPorRota } from "@/testes/render";
import PainelPage from "@/pages/painel/PainelPage";
import { isoDe } from "@/pages/calendario/modelo";

afterEach(() => vi.restoreAllMocks());

const emDias = (n: number) => {
  const d = new Date();
  return isoDe(new Date(d.getFullYear(), d.getMonth(), d.getDate() + n));
};

function api(eventos: unknown, status = 200) {
  responderPorRota({
    "/eventos": { status, corpo: eventos },
    "/projetos": {
      corpo: pagina([
        { id: 1, nome: "Reforço escolar", tipo: "projeto_da_casa", eixoAtuacaoId: 1, descricao: null, ativo: true, criadoEm: "2026-02-02T00:00:00Z" },
      ]),
    },
    "/ciclos": { corpo: pagina([]) },
    "/eixos-de-atuacao": { corpo: pagina([]) },
    "/usuarios": { corpo: pagina([]) },
  });
}

describe("Painel: eventos futuros", () => {
  it("lista os próximos eventos com projeto e esconde os passados", async () => {
    api([
      { id: 1, data: emDias(-3), titulo: "Evento de ontem", projetoId: 1, tipo: "evento" },
      { id: 2, data: emDias(2), titulo: "Passeio ao museu", projetoId: 1, tipo: "evento" },
    ]);
    renderizar(<PainelPage />, { papeis: ["coordenacao"] });

    expect(await screen.findByText("Passeio ao museu")).toBeInTheDocument();
    expect(screen.queryByText("Evento de ontem")).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Abrir calendário" })).toHaveAttribute("href", "/calendario");
  });

  it("mostra no máximo 5 eventos", async () => {
    api(Array.from({ length: 8 }, (_, i) => ({ id: i + 1, data: emDias(i), titulo: `Evento ${i + 1}`, projetoId: 1, tipo: "evento" })));
    renderizar(<PainelPage />, { papeis: ["coordenacao"] });
    await screen.findByText("Evento 1");
    expect(screen.queryByText("Evento 6")).not.toBeInTheDocument();
  });

  it("mostra aviso, sem dado inventado, quando a API falha", async () => {
    api({ erro: { codigo: "erro_interno", mensagem: "x" } }, 500);
    renderizar(<PainelPage />, { papeis: ["coordenacao"] });
    expect(await screen.findByText("Não foi possível carregar os eventos.")).toBeInTheDocument();
  });

  it("mostra aviso de acesso no 403", async () => {
    api({ erro: { codigo: "sem_permissao", mensagem: "x" } }, 403);
    renderizar(<PainelPage />, { papeis: ["psicologo"] });
    expect(await screen.findByText("Não foi possível carregar os eventos.")).toBeInTheDocument();
  });
});
