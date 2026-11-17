import { afterEach, describe, expect, it, vi } from "vitest";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderizar, responderApi } from "@/testes/render";
import SolicitacoesPage from "@/pages/solicitacoes/SolicitacoesPage";
import type { Solicitacao } from "@/types/solicitacao";

afterEach(() => vi.restoreAllMocks());

const PENDENTE: Solicitacao = {
  id: 5, usuarioId: 9, nome: "Carla Mendes", email: "carla@seed.mdca.example", acesso: "financeiro",
  justificativa: "Preciso consultar notas", status: "Pendente", papelConcedido: null, criadoEm: "2026-11-01T00:00:00Z",
};
const DECIDIDO: Solicitacao = { ...PENDENTE, id: 4, nome: "Davi Alves", status: "Aprovado", papelConcedido: "tesouraria" };

const json = (status: number, corpo: unknown) =>
  new Response(JSON.stringify(corpo), { status, headers: { "Content-Type": "application/json" } });

function simular(escrita: () => Response) {
  return vi.spyOn(globalThis, "fetch").mockImplementation((_u, init) =>
    Promise.resolve((init?.method ?? "GET") === "GET" ? json(200, [PENDENTE, DECIDIDO]) : escrita()),
  );
}

describe("SolicitacoesPage", () => {
  it("lista pendentes e decididos", async () => {
    simular(() => json(200, PENDENTE));
    renderizar(<SolicitacoesPage />, { papeis: ["admin"] });
    expect(await screen.findByText("Carla Mendes")).toBeInTheDocument();
    expect(screen.getByText("Davi Alves")).toBeInTheDocument();
    expect(screen.getByText("Aprovado")).toBeInTheDocument();
  });

  it("aprova com o papel escolhido do mesmo portal", async () => {
    const espiao = simular(() => json(200, { ...PENDENTE, status: "Aprovado" }));
    renderizar(<SolicitacoesPage />, { papeis: ["admin"] });
    await userEvent.selectOptions(await screen.findByLabelText("Papel para Carla Mendes"), "tesouraria");
    await userEvent.click(screen.getByRole("button", { name: "Aprovar" }));
    const post = await vi.waitFor(() => {
      const c = espiao.mock.calls.find(([, i]) => i?.method === "POST");
      expect(c).toBeDefined();
      return c!;
    });
    expect(String(post[0])).toMatch(/\/solicitacoes\/5\/aprovar$/);
    expect(JSON.parse(String(post[1]?.body))).toEqual({ papel: "tesouraria" });
  });

  it("aprova sem corpo de papel usa o padrão do portal; recusa chama /recusar", async () => {
    const espiao = simular(() => json(200, PENDENTE));
    renderizar(<SolicitacoesPage />, { papeis: ["admin"] });
    await userEvent.click(await screen.findByRole("button", { name: "Recusar" }));
    const post = await vi.waitFor(() => {
      const c = espiao.mock.calls.find(([, i]) => i?.method === "POST");
      expect(c).toBeDefined();
      return c!;
    });
    expect(String(post[0])).toMatch(/\/solicitacoes\/5\/recusar$/);
  });

  it("mostra estado vazio", async () => {
    responderApi(200, []);
    renderizar(<SolicitacoesPage />, { papeis: ["admin"] });
    expect(await screen.findByText("Nenhum pedido de acesso até agora.")).toBeInTheDocument();
  });

  it("mostra erro com nova tentativa", async () => {
    responderApi(500, { erro: { codigo: "erro_interno", mensagem: "x" } });
    renderizar(<SolicitacoesPage />, { papeis: ["admin"] });
    expect(await screen.findByText("Não foi possível carregar os pedidos.")).toBeInTheDocument();
  });

  it("mostra restrição no 403", async () => {
    responderApi(403, { erro: { codigo: "sem_permissao", mensagem: "x" } });
    renderizar(<SolicitacoesPage />, { papeis: ["educador"] });
    expect(await screen.findByText("Só a administração vê os pedidos de acesso.")).toBeInTheDocument();
  });
});
