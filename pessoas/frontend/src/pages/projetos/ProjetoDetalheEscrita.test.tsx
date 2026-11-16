import { afterEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Route, Routes } from "react-router-dom";
import { pagina, renderizar } from "@/testes/render";
import ProjetoDetalhePage from "@/pages/projetos/ProjetoDetalhePage";
import {
  ComSessao,
  PERMISSOES_DE_COORDENACAO,
  PERMISSOES_DE_EDUCADOR,
  chamadas,
  responderPorMetodo,
} from "./apoioDeTeste";

afterEach(() => vi.restoreAllMocks());

const PROJETO = {
  id: 1,
  nome: "Reforço escolar",
  tipo: "projeto_da_casa",
  eixoAtuacaoId: 1,
  descricao: "Apoio escolar no contraturno.",
  ativo: true,
  criadoEm: "2026-02-02T00:00:00Z",
  coordenador: "Ana Coord",
  coordenadorId: 7,
};
const MEMBRO = {
  projetoId: 1,
  usuarioId: 5,
  nome: "Bia Educadora",
  email: "b@x",
  papeis: ["educador"],
  papelNoProjeto: "educador",
  nascimento: null,
};
const crianca = (id: number, nome: string, projetoId: number | null) => ({
  id,
  nome,
  nascimento: "2016-01-01",
  responsavel: "Resp",
  projetoId,
  ativo: true,
});
const usuario = (id: number, nome: string) => ({
  id,
  nome,
  email: "u@x",
  ativo: true,
  papeis: ["educador"],
  criadoEm: "2026-01-01T00:00:00Z",
});

const BASE = {
  "GET /projetos/membros": { corpo: [MEMBRO] },
  "GET /projetos": { corpo: pagina([PROJETO, { ...PROJETO, id: 2, nome: "Música" }]) },
  "GET /ciclos": { corpo: pagina([]) },
  "GET /eixos-de-atuacao": { corpo: pagina([{ id: 1, codigo: "ed", nome: "Educação" }]) },
  "GET /criancas": { corpo: [crianca(20, "Caio Teste", 1), crianca(21, "Duda Teste", 2)] },
  "GET /eventos": {
    corpo: [
      { id: 1, data: "2099-05-01", titulo: "Festa do projeto", projetoId: 1, tipo: "evento" },
      { id: 2, data: "2099-05-02", titulo: "Evento da música", projetoId: 2, tipo: "evento" },
    ],
  },
  "GET /usuarios": { corpo: pagina([usuario(5, "Bia Educadora"), usuario(8, "Caco Novo")]) },
};

function tela() {
  return (
    <Routes>
      <Route path="/projetos/:id" element={<ProjetoDetalhePage />} />
    </Routes>
  );
}

function comoCoordenacao() {
  renderizar(
    <ComSessao papel="coordenacao" permissoes={PERMISSOES_DE_COORDENACAO}>
      {tela()}
    </ComSessao>,
    { rota: "/projetos/1" },
  );
}

describe("ProjetoDetalhePage: equipe, crianças e eventos", () => {
  it("lista a equipe, só as crianças e só os eventos do projeto", async () => {
    responderPorMetodo(BASE);
    comoCoordenacao();
    expect(await screen.findByText("Bia Educadora")).toBeInTheDocument();
    expect(await screen.findByRole("link", { name: "Caio Teste" })).toHaveAttribute("href", "/criancas/20");
    expect(screen.queryByText("Duda Teste")).not.toBeInTheDocument();
    expect(await screen.findByText("Festa do projeto")).toBeInTheDocument();
    expect(screen.queryByText("Evento da música")).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Novo evento" })).toHaveAttribute(
      "href",
      "/calendario?projeto=1&novo=1",
    );
    expect(screen.getByRole("link", { name: "Ver no calendário" })).toHaveAttribute(
      "href",
      "/calendario?projeto=1",
    );
  });

  it("educador vê tudo, sem botões de escrita e sem buscar usuários", async () => {
    const espiao = responderPorMetodo(BASE);
    renderizar(
      <ComSessao papel="educador" permissoes={PERMISSOES_DE_EDUCADOR}>
        {tela()}
      </ComSessao>,
      { rota: "/projetos/1" },
    );
    expect(await screen.findByText("Bia Educadora")).toBeInTheDocument();
    expect(await screen.findByText("Festa do projeto")).toBeInTheDocument();
    for (const nome of [/Remover/, /Adicionar/, /Configurações/]) {
      expect(screen.queryByRole("button", { name: nome })).not.toBeInTheDocument();
    }
    expect(screen.queryByRole("link", { name: "Novo evento" })).not.toBeInTheDocument();
    expect(chamadas(espiao, "GET", "/usuarios")).toHaveLength(0);
  });

  it("adiciona pessoa à equipe", async () => {
    const espiao = responderPorMetodo({ ...BASE, "POST /projetos/1/membros": { status: 204 } });
    comoCoordenacao();
    await userEvent.click(await screen.findByRole("button", { name: "Adicionar à equipe" }));
    await screen.findByRole("option", { name: "Caco Novo" });
    expect(screen.queryByRole("option", { name: "Bia Educadora" })).not.toBeInTheDocument();
    await userEvent.selectOptions(screen.getByLabelText("Pessoa"), "8");
    await userEvent.selectOptions(screen.getByLabelText("Papel no projeto"), "fiscal");
    await userEvent.click(screen.getByRole("button", { name: "Adicionar" }));
    await waitFor(() => expect(chamadas(espiao, "POST", "/projetos/1/membros")).toHaveLength(1));
    expect(chamadas(espiao, "POST", "/projetos/1/membros")[0]).toEqual({ usuarioId: 8, papel: "fiscal" });
  });

  it("mostra o 422 ao adicionar membro", async () => {
    responderPorMetodo({
      ...BASE,
      "POST /projetos/1/membros": {
        status: 422,
        corpo: { erro: { codigo: "dado_invalido", mensagem: "Papel inválido no projeto." } },
      },
    });
    comoCoordenacao();
    await userEvent.click(await screen.findByRole("button", { name: "Adicionar à equipe" }));
    await screen.findByRole("option", { name: "Caco Novo" });
    await userEvent.selectOptions(screen.getByLabelText("Pessoa"), "8");
    await userEvent.click(screen.getByRole("button", { name: "Adicionar" }));
    expect(await screen.findByText("Papel inválido no projeto.")).toBeInTheDocument();
  });

  it("remove pessoa da equipe com DELETE do vínculo", async () => {
    const espiao = responderPorMetodo({ ...BASE, "DELETE /projetos/1/membros/5": { status: 204 } });
    comoCoordenacao();
    await userEvent.click(await screen.findByRole("button", { name: "Remover da equipe" }));
    const dialogo = await screen.findByRole("dialog");
    await userEvent.click(within(dialogo).getByRole("button", { name: "Remover da equipe" }));
    await waitFor(() => expect(chamadas(espiao, "DELETE", "/projetos/1/membros/5")).toHaveLength(1));
  });

  it("move criança de outro projeto, avisando da troca", async () => {
    const espiao = responderPorMetodo({ ...BASE, "PATCH /criancas/21": { corpo: crianca(21, "Duda Teste", 1) } });
    comoCoordenacao();
    await userEvent.click(await screen.findByRole("button", { name: "Adicionar criança" }));
    await screen.findByRole("option", { name: "Duda Teste" });
    await userEvent.selectOptions(screen.getByLabelText("Criança"), "21");
    expect(screen.getByRole("dialog")).toHaveTextContent("Duda Teste está em Música e será movida para este.");
    await userEvent.click(screen.getByRole("button", { name: "Adicionar" }));
    await waitFor(() => expect(chamadas(espiao, "PATCH", "/criancas/21")).toHaveLength(1));
    expect(chamadas(espiao, "PATCH", "/criancas/21")[0]).toEqual({ projetoId: 1 });
  });

  it("remove criança do projeto com projetoId null", async () => {
    const espiao = responderPorMetodo({ ...BASE, "PATCH /criancas/20": { corpo: crianca(20, "Caio Teste", null) } });
    comoCoordenacao();
    await userEvent.click(await screen.findByRole("button", { name: "Remover do projeto" }));
    const dialogo = await screen.findByRole("dialog");
    await userEvent.click(within(dialogo).getByRole("button", { name: "Remover do projeto" }));
    await waitFor(() => expect(chamadas(espiao, "PATCH", "/criancas/20")).toHaveLength(1));
    expect(chamadas(espiao, "PATCH", "/criancas/20")[0]).toEqual({ projetoId: null });
  });

  it("edita as configurações com PATCH, sem reenviar o coordenador que não mudou", async () => {
    const espiao = responderPorMetodo({ ...BASE, "PATCH /projetos/1": { corpo: PROJETO } });
    comoCoordenacao();
    await userEvent.click(await screen.findByRole("button", { name: "Configurações do projeto" }));
    const nome = await screen.findByLabelText("Nome");
    await userEvent.clear(nome);
    await userEvent.type(nome, "Reforço 2");
    await userEvent.click(screen.getByRole("button", { name: "Salvar" }));
    await waitFor(() => expect(chamadas(espiao, "PATCH", "/projetos/1")).toHaveLength(1));
    expect(chamadas(espiao, "PATCH", "/projetos/1")[0]).toEqual({
      nome: "Reforço 2",
      tipo: "projeto_da_casa",
      eixoAtuacaoId: 1,
      descricao: "Apoio escolar no contraturno.",
    });
  });
});
