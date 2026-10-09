import { afterEach, describe, expect, it, vi } from "vitest";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderizar, responderApi } from "@/testes/render";
import AuditoriaPage from "@/pages/auditoria/AuditoriaPage";
import type { RegistroDeAuditoria } from "@/types/auditoria";

afterEach(() => vi.restoreAllMocks());

const ALTERACAO: RegistroDeAuditoria = {
  id: 3,
  usuarioId: 2,
  usuarioNome: "Ana Paula Ribeiro",
  acao: "atualizar",
  entidade: "projeto",
  entidadeId: 1,
  ocorridoEm: "2026-10-06T21:00:00Z",
  detalhes: { vagas: { antes: 40, depois: 45 } },
};

const BOOTSTRAP: RegistroDeAuditoria = {
  id: 1,
  usuarioId: null,
  usuarioNome: null,
  acao: "criar",
  entidade: "usuario",
  entidadeId: 1,
  ocorridoEm: "2026-09-22T12:00:00Z",
  detalhes: { nome: "Carlos Eduardo Nunes", origem: "bootstrap_cli" },
};

// RN08: o backend devolve `detalhes: null` para conteúdo psicossocial.
const CONFIDENCIAL: RegistroDeAuditoria = {
  id: 2,
  usuarioId: 5,
  usuarioNome: "Marina Prado Teixeira",
  acao: "atualizar",
  entidade: "atendimento_conteudo",
  entidadeId: 9,
  ocorridoEm: "2026-10-01T15:00:00Z",
  detalhes: null,
};

function pagina(itens: RegistroDeAuditoria[], total = itens.length) {
  return { itens, total, pagina: 1, tamanho: 50 };
}

describe("AuditoriaPage", () => {
  it("mostra quem fez o quê, com antes e depois, no horário de Porto Alegre", async () => {
    responderApi(200, pagina([ALTERACAO, BOOTSTRAP]));
    renderizar(<AuditoriaPage />, { papeis: ["coordenacao"] });

    const linhas = within(await screen.findByRole("table")).getAllByRole("row");
    expect(linhas[1]).toHaveTextContent("Ana Paula Ribeiro");
    expect(linhas[1]).toHaveTextContent("Alterou");
    expect(linhas[1]).toHaveTextContent("Projeto #1");
    expect(linhas[1]).toHaveTextContent("vagas: 40 → 45");
    expect(linhas[1]).toHaveTextContent("06/10/2026, 18:00"); // 21:00 UTC
    // Ação sem pessoa (criação do primeiro admin) é do sistema.
    expect(linhas[2]).toHaveTextContent("Sistema");
  });

  it("conteúdo psicossocial aparece só como metadado (RN08)", async () => {
    responderApi(200, pagina([CONFIDENCIAL]));
    renderizar(<AuditoriaPage />, { papeis: ["admin"] });

    const linha = within(await screen.findByRole("table")).getAllByRole("row")[1];
    expect(linha).toHaveTextContent("Marina Prado Teixeira");
    expect(linha).toHaveTextContent("—");
  });

  it("filtrar por tipo pede ao servidor, voltando para a página 1", async () => {
    const chamada = responderApi(200, pagina([ALTERACAO]));
    renderizar(<AuditoriaPage />, { papeis: ["admin"] });
    await screen.findByRole("table");

    await userEvent.selectOptions(screen.getByLabelText("Tipo de registro"), "projeto");

    const urls = chamada.mock.calls.map(([url]) => String(url));
    expect(urls.at(-1)).toContain("entidade=projeto");
    expect(urls.at(-1)).toContain("pagina=1");
  });

  it("pagina pelo servidor quando há mais de 50 registros", async () => {
    const chamada = responderApi(200, pagina([ALTERACAO], 120));
    renderizar(<AuditoriaPage />, { papeis: ["admin"] });

    expect(await screen.findByText("Página 1 de 3")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Anterior" })).toBeDisabled();

    await userEvent.click(screen.getByRole("button", { name: "Próxima" }));

    expect(await screen.findByText("Página 2 de 3")).toBeInTheDocument();
    expect(String(chamada.mock.calls.at(-1)?.[0])).toContain("pagina=2");
  });

  it("explica o 403 para quem não pode ler a trilha", async () => {
    responderApi(403, { erro: { codigo: "sem_permissao", mensagem: "papel insuficiente" } });
    renderizar(<AuditoriaPage />, { papeis: ["educador"] });

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Só a administração e a coordenação consultam a trilha de auditoria.",
    );
  });

  it("não oferece editar, apagar nem exportar registro (RN14)", async () => {
    responderApi(200, pagina([ALTERACAO]));
    renderizar(<AuditoriaPage />, { papeis: ["admin"] });
    await screen.findByRole("table");

    expect(
      screen.queryByRole("button", { name: /editar|excluir|apagar|remover|exportar/i }),
    ).not.toBeInTheDocument();
  });
});
