import { afterEach, describe, expect, it, vi } from "vitest";
import { screen } from "@testing-library/react";
import { pagina } from "@/testes/render";
import FichasPage from "@/pages/fichas/FichasPage";
import { renderizarComo, rotearApi } from "@/pages/fichas/apoioDeTeste";

afterEach(() => vi.restoreAllMocks());

function api() {
  return rotearApi({
    "GET /fichas": { corpo: [] },
    "GET /criancas": { corpo: [] },
    "GET /projetos": { corpo: pagina([]) },
    "GET /usuarios": { corpo: pagina([]) },
  });
}

/**
 * `?novo=<modelo>` abre o formulário direto, e quem monta a URL é qualquer um.
 *
 * A Ficha de Evolução é conteúdo psicossocial (RN08): só a psicologia escreve.
 * E **o backend não segura isto**: `POST /fichas` exige apenas
 * `preencher_fichas` — admin, coordenação, educador e psicólogo — e
 * `services/fichas.py::criar` não confere `atender` para os modelos
 * psicossociais. Pior, `listar` devolve ficha psicossocial só ao autor e a
 * psicólogos: uma ficha gravada por educador fica ilegível até para a
 * coordenação.
 *
 * Enquanto o backend não fechar, esta tela é a única barreira.
 */
describe("fichas: ?novo= vindo da URL", () => {
  it("educador NÃO abre a Ficha de Evolução pelo link", async () => {
    api();
    renderizarComo(<FichasPage />, {
      rota: "/fichas?novo=evolucao&projeto=1",
      papel: "educador",
      permissoes: { atender: false },
    });

    // Cai na lista, como um `?novo=` com chave inexistente.
    expect(await screen.findByText("Preencher uma ficha")).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Ficha de Evolução" })).not.toBeInTheDocument();
  });

  it("coordenação também não — preenche fichas, mas não atende", async () => {
    api();
    renderizarComo(<FichasPage />, {
      rota: "/fichas?novo=evolucao&projeto=1",
      papel: "coordenacao",
      permissoes: { atender: false, verEquipe: true, gerir: true },
    });

    expect(await screen.findByText("Preencher uma ficha")).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Ficha de Evolução" })).not.toBeInTheDocument();
  });

  it("psicólogo abre normalmente — o link continua servindo para quem é da psicologia", async () => {
    api();
    renderizarComo(<FichasPage />, {
      rota: "/fichas?novo=evolucao&projeto=1",
      papel: "psicologo",
      permissoes: { atender: true },
    });

    expect(await screen.findByRole("heading", { name: "Ficha de Evolução" })).toBeInTheDocument();
  });

  it("modelo que o papel PODE preencher continua abrindo pelo link", async () => {
    api();
    renderizarComo(<FichasPage />, {
      rota: "/fichas?novo=educando",
      papel: "educador",
      permissoes: { atender: false },
    });

    expect(await screen.findByRole("heading", { name: "Cadastro de Educandos" })).toBeInTheDocument();
  });
});
