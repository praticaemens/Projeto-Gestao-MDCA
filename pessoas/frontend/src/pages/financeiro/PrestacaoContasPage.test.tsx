import { afterEach, describe, expect, it, vi } from "vitest";
import { screen } from "@testing-library/react";
import { renderizar, responderApi } from "@/testes/render";
import PrestacaoContasPage from "@/pages/financeiro/PrestacaoContasPage";
import type { PrestacaoDeContas } from "@/types/financeiro";

afterEach(() => vi.restoreAllMocks());

/**
 * A rubrica aqui vem do banco. Na revisão do PR #13 esta tela somava no
 * navegador sobre uma lista fixa de categorias e ignorava as cadastradas,
 * fazendo a prestação divergir dos lançamentos.
 */
const PRESTACAO: PrestacaoDeContas = {
  itens: [
    { rubrica: "Alimentação", tipo: "saida", registros: 3, total: 450 },
    { rubrica: "Doação PF", tipo: "entrada", registros: 1, total: 1000 },
  ],
  totalEntradas: 1000,
  totalSaidas: 450,
  resultado: 550,
};

describe("PrestacaoContasPage", () => {
  it("mostra as rubricas que o backend agregou", async () => {
    responderApi(200, PRESTACAO);
    renderizar(<PrestacaoContasPage />);

    expect(await screen.findByText("Alimentação")).toBeInTheDocument();
    expect(screen.getByText("Doação PF")).toBeInTheDocument();
    // Aparece no subtítulo e na célula da linha; basta estar na tabela.
    expect(screen.getAllByText(/R\$\s*450,00/).length).toBeGreaterThan(1);
  });

  it("avisa quando a conta não pode ver a prestação", async () => {
    responderApi(403, { erro: { codigo: "sem_permissao", mensagem: "sem acesso" } });
    renderizar(<PrestacaoContasPage />);

    expect(await screen.findByText(/não tem acesso à prestação de contas/)).toBeInTheDocument();
  });
});
