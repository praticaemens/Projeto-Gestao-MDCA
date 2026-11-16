import { afterEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { pagina, renderizar } from "@/testes/render";
import ProjetosPage from "@/pages/projetos/ProjetosPage";
import {
  ComSessao,
  PERMISSOES_DE_COORDENACAO,
  PERMISSOES_DE_EDUCADOR,
  chamadas,
  responderPorMetodo,
} from "./apoioDeTeste";

afterEach(() => vi.restoreAllMocks());

const REFORCO = {
  id: 1,
  nome: "Reforço escolar",
  tipo: "projeto_da_casa",
  eixoAtuacaoId: 1,
  descricao: null,
  ativo: true,
  criadoEm: "2026-02-02T00:00:00Z",
};

const ROTAS = {
  "GET /projetos": { corpo: pagina([REFORCO]) },
  "GET /eixos-de-atuacao": { corpo: pagina([{ id: 1, codigo: "ed", nome: "Educação" }]) },
  "GET /usuarios": {
    corpo: pagina([
      { id: 7, nome: "Ana Coord", email: "a@x", ativo: true, papeis: ["coordenacao"], criadoEm: "2026-01-01T00:00:00Z" },
    ]),
  },
};

function tela(permissoes = PERMISSOES_DE_COORDENACAO) {
  renderizar(
    <ComSessao papel="coordenacao" permissoes={permissoes}>
      <ProjetosPage />
    </ComSessao>,
  );
}

async function preencherObrigatorios() {
  await userEvent.type(await screen.findByLabelText("Nome"), "X");
  await screen.findByRole("option", { name: "Educação" });
  await userEvent.selectOptions(screen.getByLabelText("Eixo de atuação"), "1");
}

describe("ProjetosPage: novo projeto", () => {
  it("envia o POST com o corpo certo", async () => {
    const espiao = responderPorMetodo({ ...ROTAS, "POST /projetos": { corpo: REFORCO } });
    tela();

    await userEvent.click(await screen.findByRole("button", { name: "Novo projeto" }));
    await userEvent.type(await screen.findByLabelText("Nome"), "  Oficina de leitura ");
    await userEvent.selectOptions(screen.getByLabelText("Tipo"), "edital_externo");
    await screen.findByRole("option", { name: "Educação" });
    await userEvent.selectOptions(screen.getByLabelText("Eixo de atuação"), "1");
    await screen.findByRole("option", { name: "Ana Coord" });
    await userEvent.selectOptions(screen.getByLabelText(/Coordenador/), "7");
    await userEvent.click(screen.getByRole("button", { name: "Criar projeto" }));

    await waitFor(() => expect(chamadas(espiao, "POST", "/projetos")).toHaveLength(1));
    expect(chamadas(espiao, "POST", "/projetos")[0]).toEqual({
      nome: "Oficina de leitura",
      tipo: "edital_externo",
      eixoAtuacaoId: 1,
      descricao: null,
      coordenadorId: 7,
    });
  });

  it("exige nome antes de enviar", async () => {
    const espiao = responderPorMetodo(ROTAS);
    tela();
    await userEvent.click(await screen.findByRole("button", { name: "Novo projeto" }));
    await userEvent.click(await screen.findByRole("button", { name: "Criar projeto" }));
    expect(await screen.findByText("Informe o nome do projeto.")).toBeInTheDocument();
    expect(chamadas(espiao, "POST", "/projetos")).toHaveLength(0);
  });

  it("mostra a mensagem do 422 sem fechar o formulário", async () => {
    responderPorMetodo({
      ...ROTAS,
      "POST /projetos": {
        status: 422,
        corpo: { erro: { codigo: "dado_invalido", mensagem: "Tipo de projeto inválido." } },
      },
    });
    tela();
    await userEvent.click(await screen.findByRole("button", { name: "Novo projeto" }));
    await preencherObrigatorios();
    await userEvent.click(screen.getByRole("button", { name: "Criar projeto" }));
    expect(await screen.findByText("Tipo de projeto inválido.")).toBeInTheDocument();
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("explica o 403", async () => {
    responderPorMetodo({
      ...ROTAS,
      "POST /projetos": { status: 403, corpo: { erro: { codigo: "sem_permissao", mensagem: "x" } } },
    });
    tela();
    await userEvent.click(await screen.findByRole("button", { name: "Novo projeto" }));
    await preencherObrigatorios();
    await userEvent.click(screen.getByRole("button", { name: "Criar projeto" }));
    expect(await screen.findByText("Você não tem permissão para esta ação.")).toBeInTheDocument();
  });

  it("omite o coordenador sem verEquipe e não busca usuários", async () => {
    const espiao = responderPorMetodo(ROTAS);
    tela({ ...PERMISSOES_DE_COORDENACAO, verEquipe: false });
    await userEvent.click(await screen.findByRole("button", { name: "Novo projeto" }));
    await screen.findByLabelText("Nome");
    expect(screen.queryByLabelText(/Coordenador/)).not.toBeInTheDocument();
    expect(chamadas(espiao, "GET", "/usuarios")).toHaveLength(0);
  });

  it("não oferece Novo projeto a quem não gere", async () => {
    responderPorMetodo(ROTAS);
    renderizar(
      <ComSessao papel="educador" permissoes={PERMISSOES_DE_EDUCADOR}>
        <ProjetosPage />
      </ComSessao>,
    );
    expect(await screen.findByText("Reforço escolar")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Novo projeto" })).not.toBeInTheDocument();
  });
});
