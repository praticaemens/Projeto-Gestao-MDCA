import { afterEach, describe, expect, it, vi } from "vitest";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { USUARIO_DE_TESTE, renderizar } from "@/testes/render";
import ConfiguracoesPage from "@/pages/configuracoes/ConfiguracoesPage";

afterEach(() => vi.restoreAllMocks());

const json = (status: number, corpo?: unknown) =>
  new Response(corpo === undefined ? null : JSON.stringify(corpo), {
    status,
    headers: { "Content-Type": "application/json" },
  });

function simular(escrita: (url: string) => Response, pedidos: unknown[] = []) {
  return vi.spyOn(globalThis, "fetch").mockImplementation((entrada, init) => {
    const url = String(entrada);
    if ((init?.method ?? "GET") === "GET") return Promise.resolve(json(200, pedidos));
    return Promise.resolve(escrita(url));
  });
}

async function preencherSenha(atual: string, nova: string, confirmacao: string) {
  await userEvent.type(await screen.findByLabelText("Senha atual"), atual);
  await userEvent.type(screen.getByLabelText("Nova senha"), nova);
  await userEvent.type(screen.getByLabelText("Confirmar nova senha"), confirmacao);
  await userEvent.click(screen.getByRole("button", { name: "Trocar senha" }));
}

describe("ConfiguracoesPage", () => {
  it("troca a senha com o corpo certo, limpa os campos e nunca mostra a senha", async () => {
    const espiao = simular(() => json(204));
    renderizar(<ConfiguracoesPage />, { papeis: ["educador"] });
    await preencherSenha("senha-antiga-123", "senha-nova-456789", "senha-nova-456789");

    const post = await vi.waitFor(() => {
      const c = espiao.mock.calls.find(([u, i]) => i?.method === "POST" && String(u).endsWith("/auth/senha"));
      expect(c).toBeDefined();
      return c!;
    });
    expect(JSON.parse(String(post[1]?.body))).toEqual({
      senhaAtual: "senha-antiga-123",
      senhaNova: "senha-nova-456789",
    });
    await vi.waitFor(() => expect(screen.getByLabelText("Senha atual")).toHaveValue(""));
    expect(screen.getByLabelText("Nova senha")).toHaveValue("");
    expect(document.body.textContent).not.toContain("senha-nova-456789");
    expect(document.body.textContent).not.toContain("senha-antiga-123");
  });

  it("não envia quando a confirmação é diferente", async () => {
    const espiao = simular(() => json(204));
    renderizar(<ConfiguracoesPage />, { papeis: ["educador"] });
    await preencherSenha("senha-antiga-123", "senha-nova-456789", "outra-coisa");
    expect(await screen.findByText("A confirmação não é igual à nova senha.")).toBeInTheDocument();
    expect(espiao.mock.calls.some(([, i]) => i?.method === "POST")).toBe(false);
  });

  it("mostra mensagem clara para senha atual errada (422) e excesso de tentativas (429)", async () => {
    let resposta = json(422, { erro: { codigo: "senha_atual_incorreta", mensagem: "Senha atual incorreta." } });
    simular(() => resposta);
    renderizar(<ConfiguracoesPage />, { papeis: ["educador"] });
    await preencherSenha("errada", "senha-nova-456789", "senha-nova-456789");
    expect(await screen.findByText("A senha atual está incorreta.")).toBeInTheDocument();

    resposta = json(429, { erro: { codigo: "muitas_tentativas", mensagem: "x" } });
    await userEvent.click(screen.getByRole("button", { name: "Trocar senha" }));
    expect(await screen.findByText(/Muitas tentativas/)).toBeInTheDocument();
  });

  it("pede acesso a outro portal e lista só os próprios pedidos com status", async () => {
    const meu = {
      id: 7, usuarioId: USUARIO_DE_TESTE.id, nome: "x", email: "x", acesso: "financeiro",
      justificativa: null, status: "Pendente", papelConcedido: null, criadoEm: "2026-11-01T00:00:00Z",
    };
    const espiao = simular(() => json(201, meu), [meu]);
    renderizar(<ConfiguracoesPage />, { papeis: ["educador"] });

    expect(await screen.findByText("Pendente")).toBeInTheDocument();
    await userEvent.selectOptions(screen.getByLabelText("Portal"), "administrativo");
    await userEvent.type(screen.getByLabelText(/Justificativa/), "Preciso ver a equipe");
    await userEvent.click(screen.getByRole("button", { name: "Pedir acesso" }));

    const post = await vi.waitFor(() => {
      const c = espiao.mock.calls.find(([u, i]) => i?.method === "POST" && String(u).endsWith("/solicitacoes"));
      expect(c).toBeDefined();
      return c!;
    });
    expect(JSON.parse(String(post[1]?.body))).toEqual({
      acesso: "administrativo",
      justificativa: "Preciso ver a equipe",
    });
  });
});
