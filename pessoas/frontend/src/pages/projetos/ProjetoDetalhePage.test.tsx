import { afterEach, describe, expect, it, vi } from "vitest";
import { screen } from "@testing-library/react";
import { Route, Routes } from "react-router-dom";
import { pagina, renderizar, responderPorRota } from "@/testes/render";
import ProjetoDetalhePage from "@/pages/projetos/ProjetoDetalhePage";

afterEach(() => vi.restoreAllMocks());

const PROJETO = {
  id: 1,
  nome: "Reforço escolar",
  tipo: "projeto_da_casa",
  eixoAtuacaoId: 1,
  descricao: "Apoio escolar no contraturno.",
  ativo: true,
  criadoEm: "2026-02-02T00:00:00Z",
};

function tela() {
  return (
    <Routes>
      <Route path="/projetos/:id" element={<ProjetoDetalhePage />} />
    </Routes>
  );
}

describe("ProjetoDetalhePage", () => {
  it("mostra os dados do projeto e seus ciclos", async () => {
    responderPorRota({
      "/ciclos": {
        corpo: pagina([
          { id: 10, projetoId: 1, ano: 2026, dataInicio: "2026-02-02", dataFim: "2026-12-11", vagas: 30, status: "em_execucao", renovacaoDeCicloId: 9 },
        ]),
      },
      "/eixos-de-atuacao": { corpo: pagina([{ id: 1, codigo: "ed", nome: "Educação" }]) },
      "/projetos/membros": { corpo: [] },
      "/criancas": { corpo: [] },
      "/eventos": { corpo: [] },
      "/projetos": { corpo: pagina([PROJETO]) },
    });
    renderizar(tela(), { rota: "/projetos/1", papeis: ["educador"] });

    expect(await screen.findByRole("heading", { name: "Reforço escolar" })).toBeInTheDocument();
    expect(await screen.findByText("Educação")).toBeInTheDocument();
    expect(await screen.findByText("02/02/2026 a 11/12/2026")).toBeInTheDocument();
    expect(screen.getByText("ciclo #9")).toBeInTheDocument();
  });

  it("avisa quando o projeto não existe", async () => {
    responderPorRota({
      "/ciclos": { corpo: pagina([]) },
      "/eixos-de-atuacao": { corpo: pagina([]) },
      "/projetos": { corpo: pagina([PROJETO]) },
    });
    renderizar(tela(), { rota: "/projetos/999", papeis: ["educador"] });
    expect(await screen.findByText("Projeto não encontrado.")).toBeInTheDocument();
  });

  it("mostra erro quando a lista de projetos falha", async () => {
    responderPorRota({
      "/ciclos": { corpo: pagina([]) },
      "/projetos": { status: 500, corpo: { erro: { codigo: "erro_interno", mensagem: "x" } } },
    });
    renderizar(tela(), { rota: "/projetos/1", papeis: ["educador"] });
    expect(await screen.findByText("Não foi possível carregar o projeto.")).toBeInTheDocument();
  });

  it("trata id que não é número como projeto não encontrado, sem chamar ciclos", async () => {
    const espiao = responderPorRota({
      "/eixos-de-atuacao": { corpo: pagina([]) },
      "/projetos": { corpo: pagina([PROJETO]) },
    });
    renderizar(tela(), { rota: "/projetos/abc", papeis: ["educador"] });
    expect(await screen.findByText("Projeto não encontrado.")).toBeInTheDocument();
    expect(espiao.mock.calls.some(([u]) => String(u).includes("/ciclos"))).toBe(false);
  });
});
