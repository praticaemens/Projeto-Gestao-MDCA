import { afterEach, describe, expect, it, vi } from "vitest";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderizar } from "@/testes/render";
import LoginPage from "@/pages/login/LoginPage";

/**
 * Exemplo de teste de tela. Copie o formato: mocka `fetch`, age como usuário
 * (userEvent), verifica o que aparece na tela — nunca estado interno.
 */

afterEach(() => vi.restoreAllMocks());

function responderCom(status: number, corpo: unknown) {
  vi.spyOn(globalThis, "fetch").mockResolvedValue(
    new Response(JSON.stringify(corpo), { status, headers: { "Content-Type": "application/json" } }),
  );
}

describe("LoginPage", () => {
  it("valida os campos antes de chamar a API", async () => {
    const chamada = vi.spyOn(globalThis, "fetch");
    renderizar(<LoginPage />);

    await userEvent.click(screen.getByRole("button", { name: /entrar/i }));

    expect(await screen.findByText("Informe seu e-mail.")).toBeInTheDocument();
    expect(chamada).not.toHaveBeenCalled();
  });

  it("não revela se o e-mail existe quando a credencial está errada", async () => {
    responderCom(401, {
      erro: { codigo: "credenciais_invalidas", mensagem: "usuário não encontrado" },
    });
    renderizar(<LoginPage />);

    await userEvent.type(screen.getByLabelText(/e-mail/i), "alguem@mdca.org.br");
    await userEvent.type(screen.getByLabelText(/senha/i), "senha-errada");
    await userEvent.click(screen.getByRole("button", { name: /entrar/i }));

    expect(await screen.findByRole("alert")).toHaveTextContent("E-mail ou senha incorretos.");
    expect(screen.queryByText(/não encontrado/i)).not.toBeInTheDocument();
  });

  it("avisa quando o rate limit de login é atingido", async () => {
    responderCom(429, { erro: { codigo: "muitas_tentativas", mensagem: "rate limit" } });
    renderizar(<LoginPage />);

    await userEvent.type(screen.getByLabelText(/e-mail/i), "alguem@mdca.org.br");
    await userEvent.type(screen.getByLabelText(/senha/i), "qualquer");
    await userEvent.click(screen.getByRole("button", { name: /entrar/i }));

    expect(await screen.findByRole("alert")).toHaveTextContent(/muitas tentativas/i);
  });
});

describe("LoginPage · falha que não é credencial", () => {
  it("não culpa a senha quando o ambiente está mal configurado", async () => {
    // Cenário real de 2026-10-01: `VITE_API_URL` não entrou no build, o app
    // chamou a si mesmo e o Cloudflare respondeu 405 com corpo vazio.
    vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response("", { status: 405 }));
    renderizar(<LoginPage />);

    await userEvent.type(screen.getByLabelText(/e-mail/i), "alguem@mdca.org.br");
    await userEvent.type(screen.getByLabelText(/senha/i), "a-senha-certa");
    await userEvent.click(screen.getByRole("button", { name: /entrar/i }));

    const aviso = await screen.findByRole("alert");
    expect(aviso).not.toHaveTextContent(/senha incorret/i);
    expect(aviso).toHaveTextContent(/não foi possível entrar/i);
  });

  it("avisa quando a resposta não é JSON", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response("<!doctype html><html></html>", { status: 200 }),
    );
    renderizar(<LoginPage />);

    await userEvent.type(screen.getByLabelText(/e-mail/i), "alguem@mdca.org.br");
    await userEvent.type(screen.getByLabelText(/senha/i), "a-senha-certa");
    await userEvent.click(screen.getByRole("button", { name: /entrar/i }));

    expect(await screen.findByRole("alert")).toHaveTextContent(/respondeu algo inesperado/i);
  });
});
