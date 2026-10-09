import { afterEach, describe, expect, it, vi } from "vitest";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { pagina, renderizar, responderApi } from "@/testes/render";
import ProjetosPage from "@/pages/projetos/ProjetosPage";
import type { Projeto } from "@/types/projeto";

afterEach(() => vi.restoreAllMocks());

const REFORCO: Projeto = {
  id: 1,
  nome: "Reforço escolar — Mathias Velho",
  tipo: "projeto_da_casa",
  eixoAtuacaoId: 1,
  descricao: null,
  ativo: true,
  criadoEm: "2026-02-02T00:00:00Z",
};

describe("ProjetosPage", () => {
  it("mostra os projetos que vieram da API", async () => {
    responderApi(200, pagina([REFORCO]));
    renderizar(<ProjetosPage />, { papeis: ["coordenacao"] });

    expect(await screen.findByText("Reforço escolar — Mathias Velho")).toBeInTheDocument();
    expect(screen.getByText("Projeto da casa")).toBeInTheDocument();
  });

  it("o nome do projeto leva ao detalhe dele", async () => {
    responderApi(200, pagina([REFORCO]));
    renderizar(<ProjetosPage />, { papeis: ["coordenacao"] });

    const link = await screen.findByRole("link", { name: "Reforço escolar — Mathias Velho" });
    expect(link).toHaveAttribute("href", "/projetos/1");
  });

  it("não traz dado nenhum quando a API não responde", async () => {
    responderApi(500, { erro: { codigo: "erro_interno", mensagem: "boom" } });
    renderizar(<ProjetosPage />, { papeis: ["coordenacao"] });

    expect(await screen.findByRole("alert")).toHaveTextContent("Não foi possível carregar");
    // A tela fica vazia de propósito: nenhum nome de projeto inventado
    // aparece para "parecer pronta".
    expect(screen.queryByText(/Reforço escolar/)).not.toBeInTheDocument();
  });

  it("explica o 403 em vez de mostrar tela quebrada", async () => {
    responderApi(403, { erro: { codigo: "sem_permissao", mensagem: "papel insuficiente" } });
    renderizar(<ProjetosPage />, { papeis: ["educador"] });

    expect(await screen.findByRole("alert")).toHaveTextContent("Você não tem acesso");
  });

  it("oferece desativar, nunca excluir (RN01/RN03)", async () => {
    responderApi(200, pagina([REFORCO]));
    renderizar(<ProjetosPage />, { papeis: ["admin"] });

    const botao = await screen.findByRole("button", { name: "Desativar" });
    expect(screen.queryByRole("button", { name: /excluir|remover|apagar/i })).not.toBeInTheDocument();

    await userEvent.click(botao);
    const dialogo = await screen.findByRole("dialog");
    expect(dialogo).toHaveTextContent("Nada é apagado.");
  });

  it("esconde a ação de quem não coordena", async () => {
    responderApi(200, pagina([REFORCO]));
    renderizar(<ProjetosPage />, { papeis: ["educador"] });

    expect(await screen.findByText("Reforço escolar — Mathias Velho")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Desativar" })).not.toBeInTheDocument();
  });
});
