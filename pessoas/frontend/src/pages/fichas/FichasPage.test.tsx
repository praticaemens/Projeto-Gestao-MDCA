import { afterEach, describe, expect, it, vi } from "vitest";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { pagina } from "@/testes/render";
import FichasPage from "@/pages/fichas/FichasPage";
import { corpoEnviado, renderizarComo, rotearApi } from "@/pages/fichas/apoioDeTeste";
import type { Crianca } from "@/types/crianca";
import type { Ficha } from "@/types/ficha";

afterEach(() => vi.restoreAllMocks());

const ANA: Crianca = { id: 7, nome: "Ana de Teste", nascimento: "2015-01-01", responsavel: "Resp", projetoId: 1, ativo: true };
const BIA: Crianca = { id: 8, nome: "Bia de Teste", nascimento: "2014-01-01", responsavel: "Resp", projetoId: 1, ativo: true };

const FICHA_ANA: Ficha = {
  id: 1,
  modelo: "educando",
  projetoId: null,
  alvos: [7],
  valores: { nome: "Valor-so-na-leitura" },
  criadoPor: 1,
  criadoEm: "2026-03-05T12:00:00Z",
};
const FICHA_BIA: Ficha = { ...FICHA_ANA, id: 2, alvos: [8] };

const EDUCADOR = { papel: "educador", permissoes: {} } as const;

function api(fichas: Ficha[]) {
  return rotearApi({
    "GET /fichas": { corpo: fichas },
    "GET /criancas": { corpo: [ANA, BIA] },
    "GET /projetos": { corpo: pagina([]) },
    "POST /fichas": { status: 201, corpo: FICHA_ANA },
  });
}

describe("FichasPage", () => {
  it("lista as fichas da API só com metadado, sem o conteúdo", async () => {
    api([FICHA_ANA]);
    renderizarComo(<FichasPage />, EDUCADOR);

    expect(await screen.findByText("05/03/2026")).toBeInTheDocument();
    expect(await screen.findByText("Ana de Teste")).toBeInTheDocument();
    expect(screen.queryByText("Valor-so-na-leitura")).not.toBeInTheDocument();
  });

  it("abre a ficha em leitura, sem editar nem excluir", async () => {
    api([FICHA_ANA]);
    renderizarComo(<FichasPage />, EDUCADOR);

    await userEvent.click(await screen.findByRole("button", { name: "Abrir" }));
    expect(await screen.findByText("Valor-so-na-leitura")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /editar|excluir|remover|apagar|exportar|baixar/i })).not.toBeInTheDocument();
  });

  it("não oferece editar, excluir nem exportar na lista", async () => {
    api([FICHA_ANA]);
    renderizarComo(<FichasPage />, EDUCADOR);

    await screen.findByText("Ana de Teste");
    expect(screen.queryByRole("button", { name: /editar|excluir|remover|apagar|exportar|csv/i })).not.toBeInTheDocument();
  });

  it("cria a ficha enviando modelo, alvos e valores", async () => {
    const espiao = api([]);
    renderizarComo(<FichasPage />, EDUCADOR);

    await userEvent.click(await screen.findByRole("button", { name: "Preencher Cadastro de Educandos" }));
    await userEvent.click(await screen.findByLabelText("Ana de Teste"));
    await userEvent.type(screen.getByLabelText("Nome"), "Nome Fictício");
    await userEvent.click(screen.getByRole("button", { name: "Salvar ficha" }));

    await vi.waitFor(() =>
      expect(corpoEnviado(espiao, "POST", "/fichas")).toEqual({
        modelo: "educando",
        alvos: [7],
        valores: { nome: "Nome Fictício" },
      }),
    );
  });

  it("não envia ficha sem dono nem campo obrigatório", async () => {
    const espiao = api([]);
    renderizarComo(<FichasPage />, EDUCADOR);

    await userEvent.click(await screen.findByRole("button", { name: "Preencher Cadastro de Educandos" }));
    await userEvent.click(await screen.findByRole("button", { name: "Salvar ficha" }));

    expect(await screen.findByText("Escolha ao menos uma criança.")).toBeInTheDocument();
    expect(screen.getByText("Preencha este campo.")).toBeInTheDocument();
    expect(corpoEnviado(espiao, "POST", "/fichas")).toBeUndefined();
  });

  it("filtra por ?crianca= e pré-seleciona a criança ao preencher", async () => {
    api([FICHA_ANA, FICHA_BIA]);
    renderizarComo(<FichasPage />, { ...EDUCADOR, rota: "/fichas?crianca=7" });

    expect(await screen.findByText("05/03/2026")).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: "Abrir" })).toHaveLength(1);
    expect(screen.getByText(/Filtrando por Ana de Teste/)).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Preencher Cadastro de Educandos" }));
    expect(await screen.findByLabelText("Ana de Teste")).toBeChecked();
    expect(screen.getByLabelText("Bia de Teste")).not.toBeChecked();
  });

  it("?novo=<modelo>&crianca=<id> abre o formulário já com a criança escolhida", async () => {
    api([]);
    renderizarComo(<FichasPage />, { ...EDUCADOR, rota: "/fichas?novo=educando&crianca=7" });

    expect(await screen.findByLabelText("Ana de Teste")).toBeChecked();
    expect(screen.getByRole("heading", { name: "Cadastro de Educandos", level: 1 })).toBeInTheDocument();
  });

  it("?ver=<id> abre a ficha em leitura", async () => {
    api([FICHA_ANA]);
    renderizarComo(<FichasPage />, { ...EDUCADOR, rota: "/fichas?ver=1" });

    expect(await screen.findByText("Valor-so-na-leitura")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /editar|excluir/i })).not.toBeInTheDocument();
  });

  it("?projeto=<id> filtra a evolução do projeto e pré-seleciona o projeto ao preencher", async () => {
    const EVOLUCAO: Ficha = { ...FICHA_ANA, id: 9, modelo: "evolucao", alvos: [], projetoId: 3 };
    const OUTRA: Ficha = { ...EVOLUCAO, id: 10, projetoId: 4 };
    rotearApi({
      "GET /fichas": { corpo: [EVOLUCAO, OUTRA] },
      "GET /criancas": { corpo: [] },
      "GET /projetos": { corpo: pagina([
        { id: 3, nome: "Reforço A", tipo: "projeto_da_casa", eixoAtuacaoId: 1, descricao: null, ativo: true, criadoEm: "2026-01-01T00:00:00Z" },
        { id: 4, nome: "Reforço B", tipo: "projeto_da_casa", eixoAtuacaoId: 1, descricao: null, ativo: true, criadoEm: "2026-01-01T00:00:00Z" },
      ]) },
    });
    renderizarComo(<FichasPage />, { papel: "psicologo", permissoes: { atender: true }, rota: "/fichas?projeto=3" });

    expect(await screen.findByText(/Filtrando por Reforço A/)).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: "Abrir" })).toHaveLength(1);
  });

  it("só oferece a Ficha de Evolução a quem atende (RN08)", async () => {
    api([]);
    const { unmount } = renderizarComo(<FichasPage />, EDUCADOR);
    await screen.findByRole("button", { name: "Preencher Cadastro de Educandos" });
    expect(screen.queryByRole("button", { name: "Preencher Ficha de Evolução" })).not.toBeInTheDocument();
    unmount();

    api([]);
    renderizarComo(<FichasPage />, { papel: "psicologo", permissoes: { atender: true } });
    expect(await screen.findByRole("button", { name: "Preencher Ficha de Evolução" })).toBeInTheDocument();
  });

  it("explica o 403 em vez de tela quebrada", async () => {
    rotearApi({ "GET /fichas": { status: 403, corpo: { erro: { codigo: "sem_permissao", mensagem: "x" } } } });
    renderizarComo(<FichasPage />, EDUCADOR);

    expect(await screen.findByRole("alert")).toHaveTextContent("Você não tem acesso a estas fichas");
  });

  it("mostra erro com nova tentativa quando a API falha", async () => {
    rotearApi({ "GET /fichas": { status: 500, corpo: { erro: { codigo: "erro_interno", mensagem: "x" } } } });
    renderizarComo(<FichasPage />, EDUCADOR);

    expect(await screen.findByRole("alert")).toHaveTextContent("Não foi possível carregar as fichas");
  });
});
