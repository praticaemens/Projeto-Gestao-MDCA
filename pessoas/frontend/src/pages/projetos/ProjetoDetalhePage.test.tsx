import { afterEach, describe, expect, it, vi } from "vitest";
import { screen, within } from "@testing-library/react";
import { Route, Routes } from "react-router-dom";
import { pagina, renderizar } from "@/testes/render";
import ProjetoDetalhePage from "@/pages/projetos/ProjetoDetalhePage";
import type { Ciclo, Projeto } from "@/types/projeto";

afterEach(() => vi.restoreAllMocks());

const REFORCO: Projeto = {
  id: 1,
  nome: "Reforço escolar — Mathias Velho",
  tipo: "projeto_da_casa",
  eixoAtuacaoId: 1,
  descricao: "Apoio em leitura e matemática no contraturno.",
  ativo: true,
  criadoEm: "2026-02-02T00:00:00Z",
};

// A cadeia do seed: 2024 -> 2025 -> 2026 (RN04).
const CICLOS: Ciclo[] = [
  {
    id: 3,
    projetoId: 1,
    ano: 2026,
    dataInicio: "2026-03-02",
    dataFim: "2026-12-11",
    vagas: 45,
    status: "em_execucao",
    renovacaoDeCicloId: 2,
  },
  {
    id: 2,
    projetoId: 1,
    ano: 2025,
    dataInicio: "2025-03-03",
    dataFim: "2025-12-12",
    vagas: 45,
    status: "encerrado",
    renovacaoDeCicloId: 1,
  },
  {
    id: 1,
    projetoId: 1,
    ano: 2024,
    dataInicio: "2024-03-04",
    dataFim: "2024-12-13",
    vagas: 40,
    status: "encerrado",
    renovacaoDeCicloId: null,
  },
];

const EIXOS = pagina([{ id: 1, codigo: "educacao", nome: "Educação" }]);

/** Uma tela, três chamadas: responde cada uma pelo caminho pedido. */
function responderPorCaminho(respostas: Record<string, [number, unknown]>) {
  return vi.spyOn(globalThis, "fetch").mockImplementation(async (entrada) => {
    const url = new URL(String(entrada), "http://teste");
    const chave = Object.keys(respostas).find((c) => url.pathname.endsWith(c));
    const [status, corpo] = (chave && respostas[chave]) || [
      404,
      { erro: { codigo: "http_404", mensagem: "" } },
    ];
    return new Response(JSON.stringify(corpo), {
      status,
      headers: { "Content-Type": "application/json" },
    });
  });
}

function abrir(caminho = "/projetos/1") {
  renderizar(
    <Routes>
      <Route path="/projetos/:id" element={<ProjetoDetalhePage />} />
    </Routes>,
    { rota: caminho, papeis: ["educador"] },
  );
}

describe("ProjetoDetalhePage", () => {
  it("mostra o projeto e os ciclos, com a cadeia de renovação", async () => {
    responderPorCaminho({
      "/projetos/1": [200, REFORCO],
      "/ciclos": [200, pagina(CICLOS)],
      "/eixos-de-atuacao": [200, EIXOS],
    });
    abrir();

    expect(await screen.findByRole("heading", { name: REFORCO.nome })).toBeInTheDocument();
    expect(await screen.findByText("Educação")).toBeInTheDocument();

    const linhas = within(await screen.findByRole("table")).getAllByRole("row");
    expect(linhas).toHaveLength(4); // cabeçalho + 3 ciclos
    expect(linhas[1]).toHaveTextContent("Renova o ciclo de 2025");
    expect(linhas[1]).toHaveTextContent("Em execução");
    expect(linhas[3]).toHaveTextContent("Primeiro ciclo");
    // Data sem hora não pode "voltar um dia" no fuso de Porto Alegre.
    expect(linhas[1]).toHaveTextContent("02/03/2026 a 11/12/2026");
  });

  it("projeto sem ciclo mostra estado vazio", async () => {
    responderPorCaminho({
      "/projetos/1": [200, REFORCO],
      "/ciclos": [200, pagina([])],
      "/eixos-de-atuacao": [200, EIXOS],
    });
    abrir();

    expect(await screen.findByText("Este projeto ainda não tem ciclos.")).toBeInTheDocument();
  });

  it("projeto inexistente vira 'não encontrado', não tela quebrada", async () => {
    responderPorCaminho({
      "/projetos/99": [
        404,
        { erro: { codigo: "projeto_nao_encontrado", mensagem: "Projeto nao encontrado." } },
      ],
      "/ciclos": [200, pagina([])],
      "/eixos-de-atuacao": [200, EIXOS],
    });
    abrir("/projetos/99");

    expect(
      await screen.findByRole("heading", { name: "Projeto não encontrado" }),
    ).toBeInTheDocument();
  });

  it("explica o 403 em vez de mostrar tela quebrada", async () => {
    responderPorCaminho({
      "/projetos/1": [403, { erro: { codigo: "sem_permissao", mensagem: "papel insuficiente" } }],
      "/ciclos": [403, { erro: { codigo: "sem_permissao", mensagem: "papel insuficiente" } }],
      "/eixos-de-atuacao": [200, EIXOS],
    });
    abrir();

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Você não tem acesso a este projeto.",
    );
  });

  it("id que não é número nem chama a API", async () => {
    const chamada = responderPorCaminho({});
    abrir("/projetos/abc");

    expect(
      await screen.findByRole("heading", { name: "Projeto não encontrado" }),
    ).toBeInTheDocument();
    expect(chamada).not.toHaveBeenCalled();
  });

  it("não oferece excluir projeto nem ciclo (RN01/RN03)", async () => {
    responderPorCaminho({
      "/projetos/1": [200, REFORCO],
      "/ciclos": [200, pagina(CICLOS)],
      "/eixos-de-atuacao": [200, EIXOS],
    });
    abrir();

    await screen.findByRole("table");
    expect(
      screen.queryByRole("button", { name: /excluir|remover|apagar/i }),
    ).not.toBeInTheDocument();
  });
});
