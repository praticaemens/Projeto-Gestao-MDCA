import { afterEach, describe, expect, it, vi } from "vitest";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { pagina, renderizar, responderPorRota } from "@/testes/render";
import CalendarioPage from "@/pages/calendario/CalendarioPage";
import { aniversarioNoAno, hojeIso } from "@/pages/calendario/modelo";
import type { Projeto } from "@/types/projeto";

afterEach(() => vi.restoreAllMocks());

const projeto = (id: number, nome: string): Projeto => ({
  id,
  nome,
  tipo: "projeto_da_casa",
  eixoAtuacaoId: 1,
  descricao: null,
  ativo: true,
  criadoEm: "2026-02-02T00:00:00Z",
});

const EVENTO = { id: 7, data: hojeIso(), titulo: "Festa junina", projetoId: 1, tipo: "evento" };
const CRIANCA = {
  id: 3,
  nome: "Ana Souza Lima",
  nascimento: `2015-${hojeIso().slice(5)}`,
  responsavel: "Resp",
  projetoId: 1,
  ativo: true,
};

function api(extra: Record<string, { status?: number; corpo: unknown }> = {}) {
  return responderPorRota({
    ...extra,
    "/eventos": { corpo: [EVENTO] },
    "/projetos": { corpo: pagina([projeto(1, "Reforço escolar"), projeto(2, "Oficina de arte")]) },
    "/criancas": { corpo: [CRIANCA] },
    "/usuarios": { corpo: pagina([]) },
  });
}

describe("CalendarioPage", () => {
  it("mostra o evento da API com o nome do projeto ao selecionar o dia", async () => {
    api();
    renderizar(<CalendarioPage />, { papeis: ["coordenacao"] });

    const detalhes = (await screen.findAllByText("Festa junina")).length;
    expect(detalhes).toBeGreaterThan(0);
    expect(await screen.findByText("Reforço escolar", { selector: "span" })).toBeInTheDocument();
  });

  it("aniversário de criança vem desligado e, ligado, mostra só o primeiro nome", async () => {
    api();
    renderizar(<CalendarioPage />, { papeis: ["coordenacao"] });
    await screen.findAllByText("Festa junina");

    const camada = screen.getByLabelText("Aniversários de crianças");
    expect(camada).not.toBeChecked();
    expect(screen.queryByText("Ana")).not.toBeInTheDocument();

    await userEvent.click(camada);
    expect(await screen.findAllByText("Ana")).not.toHaveLength(0);
    expect(screen.queryByText(/Souza/)).not.toBeInTheDocument();
    expect(screen.queryByText(/anos/)).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Ana/ })).not.toBeInTheDocument();
  });

  it("não oferece aniversário da equipe sem a permissão verEquipe", async () => {
    api();
    renderizar(<CalendarioPage />, { papeis: ["educador"] });
    await screen.findAllByText("Festa junina");
    expect(screen.queryByLabelText("Aniversários da equipe")).not.toBeInTheDocument();
  });

  it("cancela com POST em /eventos/{id}/cancelar e permite desfazer", async () => {
    const spy = api({
      "/eventos/7/cancelar": { corpo: EVENTO },
      "/eventos/7/reativar": { corpo: EVENTO },
    });
    renderizar(<CalendarioPage />, { papeis: ["coordenacao"] });
    await screen.findAllByText("Festa junina");

    await userEvent.click(await screen.findByRole("button", { name: "Cancelar evento" }));
    const dialogo = await screen.findByRole("dialog");
    await userEvent.click(within(dialogo).getByRole("button", { name: "Cancelar evento" }));

    expect(await screen.findByText(/cancelado/)).toBeInTheDocument();
    const chamadas = spy.mock.calls.map(([u, o]) => `${(o as RequestInit | undefined)?.method ?? "GET"} ${String(u)}`);
    expect(chamadas.some((c) => c.startsWith("POST") && c.endsWith("/eventos/7/cancelar"))).toBe(true);

    await userEvent.click(screen.getByRole("button", { name: "Desfazer" }));
    await vi.waitFor(() => {
      const todas = spy.mock.calls.map(([u, o]) => `${(o as RequestInit | undefined)?.method ?? "GET"} ${String(u)}`);
      expect(todas.some((c) => c.startsWith("POST") && c.endsWith("/eventos/7/reativar"))).toBe(true);
    });
  });

  it("?novo=1 abre o modal e ?projeto=2 pré-seleciona o projeto", async () => {
    api();
    renderizar(<CalendarioPage />, { papeis: ["coordenacao"], rota: "/calendario?novo=1&projeto=2" });
    const dialogo = await screen.findByRole("dialog");
    expect(within(dialogo).getByLabelText("Projeto")).toHaveValue("2");
  });

  it("?projeto= esconde eventos de outros projetos", async () => {
    api();
    renderizar(<CalendarioPage />, { papeis: ["coordenacao"], rota: "/calendario?projeto=2" });
    await screen.findByText(/Projeto: Oficina de arte/);
    expect(screen.queryByText("Festa junina")).not.toBeInTheDocument();
  });

  it("cria evento com POST /eventos", async () => {
    const spy = api();
    const responderGet = spy.getMockImplementation()!;
    spy.mockImplementation((entrada, opcoes) =>
      opcoes?.method === "POST"
        ? Promise.resolve(new Response(JSON.stringify({ ...EVENTO, id: 9, titulo: "Reunião" }), { status: 201 }))
        : responderGet(entrada, opcoes),
    );
    renderizar(<CalendarioPage />, { papeis: ["coordenacao"], rota: "/calendario?novo=1" });
    const dialogo = await screen.findByRole("dialog");
    await userEvent.type(within(dialogo).getByLabelText("Título"), "Reunião");
    await userEvent.click(within(dialogo).getByRole("button", { name: "Criar evento" }));
    await vi.waitFor(() => {
      const post = spy.mock.calls.find(([, o]) => (o as RequestInit | undefined)?.method === "POST");
      expect(post).toBeDefined();
      expect(JSON.parse(String((post![1] as RequestInit).body))).toMatchObject({ titulo: "Reunião", projetoId: 1 });
    });
  });

  it("mostra acesso restrito no 403 e erro com nova tentativa no 500", async () => {
    responderPorRota({ "/eventos": { status: 403, corpo: { erro: { codigo: "sem_permissao", mensagem: "x" } } } });
    const { unmount } = renderizar(<CalendarioPage />, { papeis: ["psicologo"] });
    expect(await screen.findByText("Seu perfil não tem acesso ao calendário.")).toBeInTheDocument();
    unmount();
    vi.restoreAllMocks();

    responderPorRota({ "/eventos": { status: 500, corpo: { erro: { codigo: "erro_interno", mensagem: "x" } } } });
    renderizar(<CalendarioPage />, { papeis: ["coordenacao"] });
    expect(await screen.findByText("Não foi possível carregar os eventos.")).toBeInTheDocument();
  });
});

describe("aniversarioNoAno", () => {
  it("leva 29/02 para 28/02 em ano não bissexto", () => {
    expect(aniversarioNoAno("2016-02-29", 2027)).toBe("2027-02-28");
    expect(aniversarioNoAno("2016-02-29", 2028)).toBe("2028-02-29");
  });
});
