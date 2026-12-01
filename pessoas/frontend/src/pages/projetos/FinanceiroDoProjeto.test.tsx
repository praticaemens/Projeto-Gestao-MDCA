import { afterEach, describe, expect, it, vi } from "vitest";
import { screen } from "@testing-library/react";
import { renderizar } from "@/testes/render";
import { FinanceiroDoProjeto } from "@/pages/projetos/FinanceiroDoProjeto";

afterEach(() => vi.restoreAllMocks());

const json = (status: number, corpo: unknown) =>
  new Response(JSON.stringify(corpo), { status, headers: { "Content-Type": "application/json" } });

function simular(saldo: number, pedidos: number) {
  return vi.spyOn(globalThis, "fetch").mockImplementation((entrada) => {
    const url = String(entrada);
    if (url.includes("/pedidos-verba"))
      return Promise.resolve(
        pedidos === 200
          ? json(200, { itens: [], total: 0, pagina: 1, tamanho: 1, porStatus: { pendente: 2, aprovado: 3, rejeitado: 0, cancelado: 0 } })
          : json(pedidos, { erro: { codigo: "sem_permissao", mensagem: "x" } }),
      );
    if (url.includes("/projetos/3"))
      return Promise.resolve(
        saldo === 200
          ? json(200, { id: 3, nome: "Reforço", tipo: "x", ativo: true, entradas: 8000, saidas: 1090, saldoRealizado: 6910 })
          : json(saldo, { erro: { codigo: "sem_permissao", mensagem: "x" } }),
      );
    return Promise.resolve(json(404, { erro: { codigo: "nao_encontrado", mensagem: "x" } }));
  });
}

describe("FinanceiroDoProjeto", () => {
  it("coordenação vê saldo do financeiro e os pedidos de verba do projeto", async () => {
    simular(200, 200);
    renderizar(<FinanceiroDoProjeto projetoId={3} />, { papeis: ["coordenacao"] });
    expect(await screen.findByText("Saldo realizado")).toBeInTheDocument();
    expect(screen.getByText(/6\.910,00/)).toBeInTheDocument();
    expect(await screen.findByText("Pedidos de verba aguardando")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Pedir verba" })).toHaveAttribute("href", "/verba");
  });

  it("educador não consulta o saldo; vê só os pedidos", async () => {
    const espiao = simular(200, 200);
    renderizar(<FinanceiroDoProjeto projetoId={3} />, { papeis: ["educador"] });
    expect(await screen.findByText("Pedidos de verba aguardando")).toBeInTheDocument();
    expect(screen.queryByText("Saldo realizado")).not.toBeInTheDocument();
    expect(espiao.mock.calls.some(([u]) => String(u).includes("/projetos/3"))).toBe(false);
  });

  it("quem aprova é levado às aprovações", async () => {
    simular(200, 200);
    renderizar(<FinanceiroDoProjeto projetoId={3} />, { papeis: ["tesouraria"] });
    expect(await screen.findByRole("link", { name: "Ver aprovações de verba" })).toHaveAttribute(
      "href",
      "/financeiro/aprovacoes",
    );
  });

  it("sem acesso a nada no financeiro, a seção não aparece", async () => {
    const espiao = simular(403, 403);
    renderizar(<FinanceiroDoProjeto projetoId={3} />, { papeis: ["coordenacao"] });
    await vi.waitFor(() => expect(espiao).toHaveBeenCalled());
    expect(screen.queryByText("Financeiro do projeto")).not.toBeInTheDocument();
  });
});
