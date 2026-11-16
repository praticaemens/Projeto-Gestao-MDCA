import { afterEach, describe, expect, it, vi } from "vitest";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { pagina } from "@/testes/render";
import AtendimentosPage from "@/pages/atendimentos/AtendimentosPage";
import { corpoEnviado, renderizarComo, rotearApi } from "@/pages/fichas/apoioDeTeste";
import type { Atendimento } from "@/types/atendimento";
import type { Projeto } from "@/types/projeto";

afterEach(() => vi.restoreAllMocks());

const AGENDADO: Atendimento = {
  id: 5,
  data: "2026-04-10",
  crianca: "Ana S.",
  psicologoId: 1,
  psicologo: "Fulana de Teste",
  projetoId: 1,
  tipo: "Individual",
  status: "Agendado",
};
const PROJETO: Projeto = {
  id: 1,
  nome: "Projeto de Teste",
  tipo: "projeto_da_casa",
  eixoAtuacaoId: 1,
  descricao: null,
  ativo: true,
  criadoEm: "2026-02-02T00:00:00Z",
};

const PSICOLOGA = { papel: "psicologo", permissoes: { atender: true } } as const;

function api() {
  return rotearApi({
    "GET /atendimentos": { corpo: [AGENDADO] },
    "GET /projetos": { corpo: pagina([PROJETO]) },
    "PATCH /atendimentos/5": { corpo: { ...AGENDADO, status: "Concluído" } },
    "POST /atendimentos": { status: 201, corpo: AGENDADO },
  });
}

describe("AtendimentosPage", () => {
  it("lista data, criança, tipo, situação e psicólogo", async () => {
    api();
    renderizarComo(<AtendimentosPage />, PSICOLOGA);

    expect(await screen.findByText("10/04/2026")).toBeInTheDocument();
    expect(screen.getByText("Ana S.")).toBeInTheDocument();
    expect(screen.getByText("Individual")).toBeInTheDocument();
    expect(screen.getAllByText("Agendado").length).toBeGreaterThan(0);
    expect(screen.getByText("Fulana de Teste")).toBeInTheDocument();
  });

  it("só quem atende vê o botão de novo atendimento e o de concluir", async () => {
    api();
    renderizarComo(<AtendimentosPage />, { papel: "coordenacao", permissoes: { gerir: true } });

    await screen.findByText("Ana S.");
    expect(screen.queryByRole("button", { name: "Novo atendimento" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Marcar como concluído" })).not.toBeInTheDocument();
  });

  it("marca como concluído enviando PATCH com o status", async () => {
    const espiao = api();
    renderizarComo(<AtendimentosPage />, PSICOLOGA);

    await userEvent.click(await screen.findByRole("button", { name: "Marcar como concluído" }));
    await vi.waitFor(() => expect(corpoEnviado(espiao, "PATCH", "/atendimentos/5")).toEqual({ status: "Concluído" }));
  });

  it("cria atendimento pelo modal, validando o que falta", async () => {
    const espiao = api();
    renderizarComo(<AtendimentosPage />, PSICOLOGA);

    await userEvent.click(await screen.findByRole("button", { name: "Novo atendimento" }));
    await userEvent.click(screen.getByRole("button", { name: "Registrar" }));
    expect(await screen.findByText(/Informe a criança/)).toBeInTheDocument();
    expect(corpoEnviado(espiao, "POST", "/atendimentos")).toBeUndefined();

    await userEvent.type(screen.getByLabelText("Criança"), "Bia T.");
    await userEvent.selectOptions(screen.getByLabelText("Projeto"), "1");
    await userEvent.click(screen.getByRole("button", { name: "Registrar" }));

    await vi.waitFor(() =>
      expect(corpoEnviado(espiao, "POST", "/atendimentos")).toEqual({
        crianca: "Bia T.",
        projetoId: 1,
        tipo: "Individual",
        status: "Agendado",
      }),
    );
  });

  it("explica o 403", async () => {
    rotearApi({ "GET /atendimentos": { status: 403, corpo: { erro: { codigo: "sem_permissao", mensagem: "x" } } } });
    renderizarComo(<AtendimentosPage />, { papel: "educador", permissoes: {} });

    expect(await screen.findByRole("alert")).toHaveTextContent("Você não tem acesso aos atendimentos");
  });
});
