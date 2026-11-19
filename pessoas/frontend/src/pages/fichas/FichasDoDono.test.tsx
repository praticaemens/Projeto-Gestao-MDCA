import { afterEach, describe, expect, it, vi } from "vitest";
import { screen } from "@testing-library/react";
import { renderizarComo, rotearApi } from "./apoioDeTeste";
import { FichasDoDono } from "./FichasDoDono";

afterEach(() => vi.restoreAllMocks());

const ficha = (id: number, modelo: string, alvos: number[], projetoId: number | null = null) => ({
  id,
  modelo,
  projetoId,
  alvos,
  valores: { nome: "texto que nao pode aparecer" },
  criadoPor: 1,
  criadoEm: "2026-11-10T12:00:00Z",
});

describe("FichasDoDono", () => {
  it("lista só as fichas da criança, pelo alvo do modelo e não só pelo id", async () => {
    rotearApi({
      "GET /fichas": {
        corpo: [
          ficha(1, "educando", [7]),
          ficha(2, "educando", [8]), // outra criança
          ficha(3, "ingresso", [7]), // modelo de PESSOA com o mesmo número: não é desta criança
        ],
      },
    });
    renderizarComo(<FichasDoDono alvo="crianca" id={7} nome="Ana" />, { papel: "coordenacao", permissoes: {} });

    expect(await screen.findAllByRole("link", { name: "Abrir" })).toHaveLength(1);
    expect(screen.getByRole("link", { name: "Abrir" })).toHaveAttribute("href", "/fichas?ver=1");
    expect(screen.queryByText("texto que nao pode aparecer")).not.toBeInTheDocument();
  });

  it("oferece preencher só o que o papel permite e leva o dono junto na URL", async () => {
    rotearApi({ "GET /fichas": { corpo: [] } });
    renderizarComo(<FichasDoDono alvo="crianca" id={7} nome="Ana" />, { papel: "educador", permissoes: {} });

    const preencher = await screen.findByRole("link", { name: /Preencher Cadastro de Educandos/i });
    expect(preencher).toHaveAttribute("href", "/fichas?novo=educando&crianca=7");
    expect(screen.getByRole("link", { name: /ver todas as fichas de Ana/i })).toHaveAttribute("href", "/fichas?crianca=7");
    expect(await screen.findByText("Nenhuma ficha que você possa ver.")).toBeInTheDocument();
  });

  it("a ficha de evolução do projeto só aparece como ação para quem atende (RN08)", async () => {
    rotearApi({ "GET /fichas": { corpo: [ficha(5, "evolucao", [], 3)] } });
    const { unmount } = renderizarComo(<FichasDoDono alvo="projeto" id={3} nome="Reforço" />, {
      papel: "coordenacao",
      permissoes: { atender: false },
    });
    expect(screen.queryByRole("link", { name: /Preencher/i })).not.toBeInTheDocument();
    unmount();

    renderizarComo(<FichasDoDono alvo="projeto" id={3} nome="Reforço" />, {
      papel: "psicologo",
      permissoes: { atender: true },
    });
    expect(await screen.findByRole("link", { name: /Preencher Ficha de Evolução/i })).toHaveAttribute(
      "href",
      "/fichas?novo=evolucao&projeto=3",
    );
  });

  it("continua mostrando o link para todas as fichas quando a API falha", async () => {
    rotearApi({ "GET /fichas": { status: 500, corpo: { erro: { codigo: "erro_interno", mensagem: "x" } } } });
    renderizarComo(<FichasDoDono alvo="crianca" id={7} nome="Ana" />, { papel: "coordenacao", permissoes: {} });

    expect(await screen.findByText("Não foi possível carregar as fichas.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /ver todas as fichas de Ana/i })).toBeInTheDocument();
  });
});
