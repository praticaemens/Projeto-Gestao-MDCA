import { afterEach, describe, expect, it, vi } from "vitest";
import { screen } from "@testing-library/react";
import { renderizar, responderApi } from "@/testes/render";
import PainelFinanceiroPage from "@/pages/financeiro/PainelFinanceiroPage";
import type { ResumoDoPainel } from "@/types/financeiro";

afterEach(() => vi.restoreAllMocks());

const RESUMO: ResumoDoPainel = {
  inicio: "2026-11-01",
  fim: "2026-11-30",
  saldo: 1250,
  entradas: 2000,
  saidas: 750,
  vencimentos: { total: 2, aPagar: 1, aReceber: 1, itens: [] },
  gastosPorCategoria: [{ nome: "Alimentação", valor: 500, percentual: 67 }],
  totalGastos: 750,
};

describe("PainelFinanceiroPage", () => {
  it("mostra os totais que o backend calculou", async () => {
    responderApi(200, RESUMO);
    renderizar(<PainelFinanceiroPage />);

    expect(await screen.findByText(/R\$\s*1\.250,00/)).toBeInTheDocument();
    expect(screen.getByText(/R\$\s*2\.000,00/)).toBeInTheDocument();
    expect(screen.getByText("Alimentação")).toBeInTheDocument();
  });

  it("diz que não há gasto, em vez de desenhar um gráfico vazio", async () => {
    responderApi(200, { ...RESUMO, gastosPorCategoria: [], totalGastos: 0 });
    renderizar(<PainelFinanceiroPage />);

    expect(await screen.findByText(/Nenhum gasto concluído neste período/)).toBeInTheDocument();
  });

  it("não inventa número quando a API falha", async () => {
    responderApi(500, { erro: { codigo: "erro_interno", mensagem: "boom" } });
    renderizar(<PainelFinanceiroPage />);

    expect(await screen.findByText(/Não foi possível carregar a visão financeira/)).toBeInTheDocument();
    expect(screen.queryByText(/R\$\s*1\.250,00/)).not.toBeInTheDocument();
  });
});
