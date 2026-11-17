import { afterEach, describe, expect, it, vi } from "vitest";
import { screen } from "@testing-library/react";
import { Route, Routes } from "react-router-dom";
import { pagina } from "@/testes/render";
import { renderizarComo, rotearApi } from "@/pages/fichas/apoioDeTeste";
import PessoaPerfilPage from "./PessoaPerfilPage";

afterEach(() => vi.restoreAllMocks());

const MARINA = {
  id: 2,
  nome: "Marina Prado",
  email: "marina@seed.mdca.example",
  ativo: true,
  papeis: ["psicologo"],
  criadoEm: "2026-01-10T00:00:00Z",
  nascimento: "1990-05-05",
};
const PROJETO = { id: 4, nome: "Reforço de Teste", tipo: "projeto_da_casa", eixoAtuacaoId: 1, descricao: null, ativo: true, criadoEm: "2026-02-02T00:00:00Z" };

const tela = (
  <Routes>
    <Route path="/pessoas/:id" element={<PessoaPerfilPage />} />
  </Routes>
);
const comoCoordenacao = { papel: "coordenacao" as const, permissoes: { gerir: true, verEquipe: true } };

describe("PessoaPerfilPage", () => {
  it("mostra a conta, os projetos de que participa e não a de outras pessoas", async () => {
    rotearApi({
      "GET /usuarios": { corpo: pagina([MARINA]) },
      "GET /projetos": { corpo: pagina([PROJETO]) },
      "GET /projetos/membros": {
        corpo: [
          { projetoId: 4, usuarioId: 2, nome: "Marina Prado", email: "m", papeis: ["psicologo"], papelNoProjeto: "membro", nascimento: null },
          { projetoId: 9, usuarioId: 99, nome: "Outra", email: "o", papeis: [], papelNoProjeto: "membro", nascimento: null },
        ],
      },
      "GET /fichas": { corpo: [] },
    });
    renderizarComo(tela, { rota: "/pessoas/2", ...comoCoordenacao });

    expect(await screen.findByRole("heading", { name: "Marina Prado" })).toBeInTheDocument();
    expect(await screen.findByRole("link", { name: "Reforço de Teste" })).toHaveAttribute("href", "/projetos/4");
    expect(screen.queryByText("Projeto 9")).not.toBeInTheDocument();
    expect(screen.getByText("05/05/1990")).toBeInTheDocument();
  });

  it("trata id que não é número e pessoa inexistente", async () => {
    rotearApi({ "GET /usuarios": { corpo: pagina([MARINA]) } });
    const { unmount } = renderizarComo(tela, { rota: "/pessoas/abc", ...comoCoordenacao });
    expect(await screen.findByText("Pessoa não encontrada.")).toBeInTheDocument();
    unmount();

    rotearApi({ "GET /usuarios": { corpo: pagina([MARINA]) } });
    renderizarComo(tela, { rota: "/pessoas/999", ...comoCoordenacao });
    expect(await screen.findByText("Pessoa não encontrada.")).toBeInTheDocument();
  });

  it("explica o 403 de quem não vê a equipe", async () => {
    rotearApi({ "GET /usuarios": { status: 403, corpo: { erro: { codigo: "sem_permissao", mensagem: "x" } } } });
    renderizarComo(tela, { rota: "/pessoas/2", papel: "educador", permissoes: {} });
    expect(await screen.findByText(/Só a administração e a coordenação/)).toBeInTheDocument();
  });
});
