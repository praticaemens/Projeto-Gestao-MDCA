import { afterEach, describe, expect, it, vi } from "vitest";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { pagina, renderizar, responderPorRota } from "@/testes/render";
import PainelPage, { cicloEmDestaque } from "@/pages/painel/PainelPage";
import type { Ciclo, Projeto } from "@/types/projeto";

afterEach(() => vi.restoreAllMocks());

const projeto = (id: number, nome: string, ativo = true): Projeto => ({
  id,
  nome,
  tipo: "projeto_da_casa",
  eixoAtuacaoId: 1,
  descricao: null,
  ativo,
  criadoEm: "2026-02-02T00:00:00Z",
});

const CICLO: Ciclo = {
  id: 10,
  projetoId: 1,
  ano: 2026,
  dataInicio: "2026-02-02",
  dataFim: "2026-12-11",
  vagas: 30,
  status: "em_execucao",
  renovacaoDeCicloId: null,
};

function api(projetos: Projeto[]) {
  responderPorRota({
    "/projetos": { corpo: pagina(projetos) },
    "/ciclos": { corpo: pagina([CICLO]) },
    "/eixos-de-atuacao": { corpo: pagina([{ id: 1, codigo: "ed", nome: "Educação" }]) },
    "/usuarios": { corpo: pagina([]) },
  });
}

describe("PainelPage", () => {
  it("mostra cartões com o ciclo em execução e o eixo, vindos da API", async () => {
    api([projeto(1, "Reforço escolar"), projeto(2, "Oficina antiga", false)]);
    renderizar(<PainelPage />, { papeis: ["coordenacao"] });

    expect(await screen.findByText("Reforço escolar")).toBeInTheDocument();
    expect(await screen.findByText(/30 vagas/)).toBeInTheDocument();
    expect(screen.getByText("Eixo: Educação")).toBeInTheDocument();
    // Por padrão só os ativos.
    expect(screen.queryByText("Oficina antiga")).not.toBeInTheDocument();
  });

  it("filtra por situação e por busca", async () => {
    api([projeto(1, "Reforço escolar"), projeto(2, "Oficina antiga", false)]);
    renderizar(<PainelPage />, { papeis: ["coordenacao"] });
    await screen.findByText("Reforço escolar");

    await userEvent.selectOptions(screen.getByLabelText("Filtrar por situação do projeto"), "todos");
    expect(await screen.findByText("Oficina antiga")).toBeInTheDocument();

    await userEvent.type(screen.getByPlaceholderText("Buscar projeto"), "reforço");
    expect(screen.queryByText("Oficina antiga")).not.toBeInTheDocument();
  });

  it("não pede a lista de pessoas a quem não é admin nem coordenação", async () => {
    api([projeto(1, "Reforço escolar")]);
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    renderizar(<PainelPage />, { papeis: ["educador"] });
    await screen.findByText("Reforço escolar");

    const urls = fetchSpy.mock.calls.map(([u]) => String(u));
    expect(urls.some((u) => u.includes("/usuarios"))).toBe(false);
    expect(screen.queryByText("Pessoas com acesso")).not.toBeInTheDocument();
  });

  it("mostra erro, sem dado inventado, quando a API falha", async () => {
    responderPorRota({ "/projetos": { status: 500, corpo: { erro: { codigo: "erro_interno", mensagem: "x" } } } });
    renderizar(<PainelPage />, { papeis: ["coordenacao"] });
    expect(await screen.findByText("Não foi possível carregar os projetos.")).toBeInTheDocument();
  });
});

describe("cicloEmDestaque", () => {
  const ciclo = (id: number, ano: number, dataInicio: string, status: Ciclo["status"]): Ciclo => ({
    ...CICLO,
    id,
    ano,
    dataInicio,
    status,
  });

  it("prefere em execução, depois planejado", () => {
    const lista = [ciclo(1, 2027, "2027-02-01", "planejado"), ciclo(2, 2026, "2026-02-01", "em_execucao")];
    expect(cicloEmDestaque(lista)?.id).toBe(2);
    expect(cicloEmDestaque([lista[0]!, ciclo(3, 2025, "2025-02-01", "encerrado")])?.id).toBe(1);
  });

  it("desempata ciclos encerrados do mesmo ano pelo início mais recente, em qualquer ordem", () => {
    const a = ciclo(1, 2025, "2025-02-01", "encerrado");
    const b = ciclo(2, 2025, "2025-08-01", "encerrado");
    expect(cicloEmDestaque([a, b])?.id).toBe(2);
    expect(cicloEmDestaque([b, a])?.id).toBe(2);
  });
});
