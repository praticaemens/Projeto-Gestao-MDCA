import { afterEach, describe, expect, it, vi } from "vitest";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { USUARIO_DE_TESTE, pagina, renderizar, responderApi } from "@/testes/render";
import PessoasPage from "@/pages/pessoas/PessoasPage";
import type { Usuario } from "@/types/usuario";

afterEach(() => vi.restoreAllMocks());

const OUTRA: Usuario = {
  id: 2,
  nome: "Marina Prado Teixeira",
  email: "marina.psicologia@seed.mdca.example",
  ativo: true,
  papeis: ["psicologo"],
  criadoEm: "2026-01-10T00:00:00Z",
};

describe("PessoasPage", () => {
  it("lista as pessoas vindas da API, com papel e situação", async () => {
    responderApi(200, pagina([OUTRA]));
    renderizar(<PessoasPage />, { papeis: ["admin"] });

    expect(await screen.findByText("Marina Prado Teixeira")).toBeInTheDocument();
    expect(screen.getByText("Psicólogo")).toBeInTheDocument();
    expect(screen.getByText("Ativo")).toBeInTheDocument();
  });

  it("revoga acesso em vez de excluir pessoa (RN01/RN13)", async () => {
    responderApi(200, pagina([OUTRA]));
    renderizar(<PessoasPage />, { papeis: ["admin"] });

    const botao = await screen.findByRole("button", { name: "Revogar acesso" });
    expect(screen.queryByRole("button", { name: /excluir|remover|apagar/i })).not.toBeInTheDocument();

    await userEvent.click(botao);
    expect(await screen.findByRole("dialog")).toHaveTextContent("ninguém é excluído deste sistema");
  });

  it("impede revogar o próprio acesso", async () => {
    const eu: Usuario = { ...OUTRA, id: USUARIO_DE_TESTE.id, nome: "Fulana de Teste" };
    responderApi(200, pagina([eu]));
    renderizar(<PessoasPage />, { papeis: ["admin"] });

    expect(await screen.findByRole("button", { name: "Revogar acesso" })).toBeDisabled();
  });
});

describe("PessoasPage: grupos e perfil", () => {
  const FUNC: Usuario = { ...OUTRA, id: 3, nome: "Carlos Educador", email: "carlos@seed.mdca.example", papeis: ["educador"] };

  it("separa Funcionários e Psicólogos em abas da mesma lista", async () => {
    responderApi(200, pagina([OUTRA, FUNC]));
    renderizar(<PessoasPage />, { papeis: ["admin"], rota: "/pessoas" });
    expect(await screen.findByText("Carlos Educador")).toBeInTheDocument();
    expect(screen.getByText("Marina Prado Teixeira")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Psicólogos" }));
    expect(screen.queryByText("Carlos Educador")).not.toBeInTheDocument();
    expect(screen.getByText("Marina Prado Teixeira")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Funcionários" }));
    expect(screen.getByText("Carlos Educador")).toBeInTheDocument();
    expect(screen.queryByText("Marina Prado Teixeira")).not.toBeInTheDocument();
  });

  it("o nome leva ao perfil da pessoa", async () => {
    responderApi(200, pagina([OUTRA]));
    renderizar(<PessoasPage />, { papeis: ["admin"] });
    expect(await screen.findByRole("link", { name: "Marina Prado Teixeira" })).toHaveAttribute("href", "/pessoas/2");
  });
});
