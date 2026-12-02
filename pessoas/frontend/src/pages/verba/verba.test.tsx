import { afterEach, describe, expect, it, vi } from "vitest";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { pagina, renderizar } from "@/testes/render";
import PedidosVerbaPage from "@/pages/verba/PedidosVerbaPage";
import AprovacoesVerbaPage from "@/pages/verba/AprovacoesVerbaPage";
import type { PedidoVerba } from "@/types/financeiro";

afterEach(() => vi.restoreAllMocks());

// Dados fictícios.
const PENDENTE: PedidoVerba = {
  id: 7, projetoId: 3, projeto: "Reforço escolar", cicloId: null, categoriaId: 1, categoria: "Material didático",
  descricao: "Lanche da oficina", justificativa: "20 participantes", valor: 180.5, necessarioAte: "2026-12-20",
  fornecedor: "Padaria do Bairro", status: "pendente", solicitanteId: 1, solicitante: "Fulana de Teste",
  decididoPorId: null, decididoPor: null, decididoEm: null, motivoDecisao: null, lancamentoId: null,
  situacaoPagamento: null, valorAprovado: null, criadoEm: "2026-12-01T10:00:00Z", atualizadoEm: "2026-12-01T10:00:00Z",
};
const DE_OUTRA: PedidoVerba = { ...PENDENTE, id: 8, solicitanteId: 99, solicitante: "Juliana Educadora" };
const APROVADO: PedidoVerba = {
  ...PENDENTE, id: 6, status: "aprovado", decididoPorId: 5, decididoPor: "Marisa Tesouraria",
  decididoEm: "2026-12-01T12:00:00Z", lancamentoId: 40, situacaoPagamento: "Pago", valorAprovado: 150,
};

const json = (status: number, corpo: unknown) =>
  new Response(JSON.stringify(corpo), { status, headers: { "Content-Type": "application/json" } });

const POR_STATUS = { pendente: 1, aprovado: 1, rejeitado: 0, cancelado: 0 };

/** Responde por rota; escrita (POST) cai em `escrita`. */
function simular(itens: PedidoVerba[], escrita: () => Response = () => json(200, PENDENTE)) {
  return vi.spyOn(globalThis, "fetch").mockImplementation((entrada, init) => {
    const url = String(entrada);
    if ((init?.method ?? "GET") !== "GET") return Promise.resolve(escrita());
    if (url.includes("/pedidos-verba/categorias")) return Promise.resolve(json(200, [{ id: 1, nome: "Material didático" }]));
    if (url.includes("/pedidos-verba")) return Promise.resolve(json(200, { ...pagina(itens), porStatus: POR_STATUS }));
    if (url.includes("/auth/eu"))
      return Promise.resolve(json(200, { id: 1, papeis: ["educador"], permissoes: {}, projetosMembroIds: [3] }));
    if (url.includes("/contas-financeiras"))
      return Promise.resolve(json(200, [{ id: 10, projetoId: 3, nome: "Conta corrente", ativa: true }]));
    if (url.includes("/opcoes")) return Promise.resolve(json(200, { formasPagamento: ["PIX", "Boleto"] }));
    if (url.includes("/projetos"))
      return Promise.resolve(
        json(200, pagina([
          { id: 3, nome: "Reforço escolar", ativo: true },
          { id: 4, nome: "Projeto de outra equipe", ativo: true },
        ])),
      );
    return Promise.resolve(json(404, { erro: { codigo: "nao_encontrado", mensagem: "x" } }));
  });
}

/** Toda chamada responde 403 (uma Response nova por chamada: o corpo só se lê uma vez). */
function negarTudo() {
  vi.spyOn(globalThis, "fetch").mockImplementation(() =>
    Promise.resolve(json(403, { erro: { codigo: "sem_permissao", mensagem: "x" } })),
  );
}

function posts(espiao: ReturnType<typeof simular>) {
  return espiao.mock.calls.filter(([, i]) => i?.method === "POST");
}

describe("PedidosVerbaPage", () => {
  it("lista os pedidos com status e situação do pagamento", async () => {
    simular([PENDENTE, APROVADO]);
    renderizar(<PedidosVerbaPage />, { papeis: ["educador"] });
    expect(await screen.findByText("Aguardando o financeiro")).toBeInTheDocument();
    expect(screen.getByText("Aprovado")).toBeInTheDocument();
    expect(screen.getByText("Pago")).toBeInTheDocument();
    expect(screen.getByText(/aprovado: R\$\s150,00/)).toBeInTheDocument();
  });

  it("oferece só os projetos de que a pessoa é membro", async () => {
    simular([]);
    renderizar(<PedidosVerbaPage />, { papeis: ["educador"] });
    const projeto = await screen.findByLabelText("Projeto");
    expect(await screen.findByRole("option", { name: "Reforço escolar" })).toBeInTheDocument();
    expect(screen.queryByRole("option", { name: "Projeto de outra equipe" })).not.toBeInTheDocument();
    expect(projeto).toBeInTheDocument();
  });

  it("envia o pedido ao financeiro", async () => {
    const espiao = simular([], () => json(201, PENDENTE));
    renderizar(<PedidosVerbaPage />, { papeis: ["educador"] });
    await screen.findByRole("option", { name: "Reforço escolar" });
    await userEvent.selectOptions(screen.getByLabelText("Projeto"), "3");
    await screen.findByRole("option", { name: "Material didático" });
    await userEvent.selectOptions(screen.getByLabelText("Categoria do gasto"), "1");
    await userEvent.type(screen.getByLabelText("O que precisa"), "Lanche da oficina");
    await userEvent.type(screen.getByLabelText("Valor (R$)"), "180,50");
    await userEvent.click(screen.getByRole("button", { name: "Enviar ao financeiro" }));
    const post = await vi.waitFor(() => {
      const c = posts(espiao)[0];
      expect(c).toBeDefined();
      return c!;
    });
    expect(String(post[0])).toMatch(/\/pedidos-verba$/);
    expect(JSON.parse(String(post[1]?.body))).toMatchObject({
      projetoId: 3, categoriaId: 1, descricao: "Lanche da oficina", valor: 180.5,
    });
  });

  it("não envia sem os campos obrigatórios", async () => {
    const espiao = simular([]);
    renderizar(<PedidosVerbaPage />, { papeis: ["educador"] });
    await userEvent.click(await screen.findByRole("button", { name: "Enviar ao financeiro" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Preencha projeto");
    expect(posts(espiao)).toHaveLength(0);
  });

  it("só quem pediu vê Cancelar, e só no pendente", async () => {
    const espiao = simular([PENDENTE, DE_OUTRA, APROVADO]);
    renderizar(<PedidosVerbaPage />, { papeis: ["educador"] });
    const botoes = await screen.findAllByRole("button", { name: "Cancelar" });
    expect(botoes).toHaveLength(1);
    await userEvent.click(botoes[0]!);
    await vi.waitFor(() => expect(String(posts(espiao)[0]?.[0])).toMatch(/\/pedidos-verba\/7\/cancelar$/));
  });

  it("mostra restrição no 403", async () => {
    negarTudo();
    renderizar(<PedidosVerbaPage />, { papeis: ["tesouraria"] });
    expect(await screen.findByText("Seu perfil não faz pedidos de verba.")).toBeInTheDocument();
  });
});

describe("AprovacoesVerbaPage", () => {
  it("aprova com conta e forma de pagamento", async () => {
    const espiao = simular([DE_OUTRA], () => json(200, { ...DE_OUTRA, status: "aprovado" }));
    renderizar(<AprovacoesVerbaPage />, { papeis: ["tesouraria"] });
    await screen.findByRole("option", { name: "Conta corrente" });
    await userEvent.selectOptions(screen.getByLabelText("Conta para o pedido 8"), "10");
    await screen.findByRole("option", { name: "PIX" });
    await userEvent.selectOptions(screen.getByLabelText("Forma de pagamento do pedido 8"), "PIX");
    await userEvent.click(screen.getByRole("button", { name: "Aprovar" }));
    const post = await vi.waitFor(() => {
      const c = posts(espiao)[0];
      expect(c).toBeDefined();
      return c!;
    });
    expect(String(post[0])).toMatch(/\/pedidos-verba\/8\/aprovar$/);
    expect(JSON.parse(String(post[1]?.body))).toEqual({
      contaFinanceiraId: 10, formaPagamento: "PIX", valor: 180.5, confirmarExcesso: false,
    });
  });

  it("acima do orçamento pede confirmação e reenvia com confirmarExcesso", async () => {
    let chamadas = 0;
    const espiao = simular([DE_OUTRA], () => {
      chamadas += 1;
      return chamadas === 1
        ? json(409, { erro: { codigo: "orcamento_excedido", mensagem: "Este gasto ultrapassa o saldo disponível.", detalhes: [] } })
        : json(200, { ...DE_OUTRA, status: "aprovado" });
    });
    renderizar(<AprovacoesVerbaPage />, { papeis: ["tesouraria"] });
    await screen.findByRole("option", { name: "Conta corrente" });
    await userEvent.selectOptions(screen.getByLabelText("Conta para o pedido 8"), "10");
    await screen.findByRole("option", { name: "PIX" });
    await userEvent.selectOptions(screen.getByLabelText("Forma de pagamento do pedido 8"), "PIX");
    await userEvent.click(screen.getByRole("button", { name: "Aprovar" }));
    await userEvent.click(await screen.findByRole("button", { name: "Aprovar mesmo assim" }));
    await vi.waitFor(() => expect(posts(espiao)).toHaveLength(2));
    expect(JSON.parse(String(posts(espiao)[1]![1]?.body)).confirmarExcesso).toBe(true);
  });

  it("rejeitar exige motivo", async () => {
    const espiao = simular([DE_OUTRA], () => json(200, { ...DE_OUTRA, status: "rejeitado" }));
    renderizar(<AprovacoesVerbaPage />, { papeis: ["diretoria"] });
    await userEvent.click(await screen.findByRole("button", { name: "Rejeitar" }));
    const confirmar = screen.getAllByRole("button", { name: "Rejeitar" }).at(-1)!;
    expect(confirmar).toBeDisabled();
    await userEvent.type(screen.getByLabelText("Motivo"), "Sem verba este mês");
    await userEvent.click(confirmar);
    const post = await vi.waitFor(() => {
      const c = posts(espiao)[0];
      expect(c).toBeDefined();
      return c!;
    });
    expect(String(post[0])).toMatch(/\/pedidos-verba\/8\/rejeitar$/);
    expect(JSON.parse(String(post[1]?.body))).toEqual({ motivo: "Sem verba este mês" });
  });

  it("não oferece decisão no pedido da própria pessoa", async () => {
    simular([PENDENTE]);
    renderizar(<AprovacoesVerbaPage />, { papeis: ["admin"] });
    expect(await screen.findByText(/Você fez este pedido/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Aprovar" })).not.toBeInTheDocument();
  });

  it("mostra restrição no 403", async () => {
    negarTudo();
    renderizar(<AprovacoesVerbaPage />, { papeis: ["educador"] });
    expect(await screen.findByText("Só o perfil financeiro aprova pedidos de verba.")).toBeInTheDocument();
  });
});

describe("AprovacoesVerbaPage — projeto sem conta financeira", () => {
  it("tesouraria cria as contas padrão do projeto ali mesmo", async () => {
    const espiao = vi.spyOn(globalThis, "fetch").mockImplementation((entrada, init) => {
      const url = String(entrada);
      if ((init?.method ?? "GET") === "POST") return Promise.resolve(json(200, []));
      if (url.includes("/pedidos-verba")) return Promise.resolve(json(200, { ...pagina([DE_OUTRA]), porStatus: POR_STATUS }));
      if (url.includes("/auth/eu")) return Promise.resolve(json(200, { id: 1, papeis: ["tesouraria"], permissoes: { lancar: true } }));
      if (url.includes("/contas-financeiras")) return Promise.resolve(json(200, []));
      if (url.includes("/opcoes")) return Promise.resolve(json(200, { formasPagamento: ["PIX"] }));
      return Promise.resolve(json(404, { erro: { codigo: "nao_encontrado", mensagem: "x" } }));
    });
    renderizar(<AprovacoesVerbaPage />, { papeis: ["tesouraria"] });
    await userEvent.click(await screen.findByRole("button", { name: "Criar contas do projeto" }));
    const post = await vi.waitFor(() => {
      const c = espiao.mock.calls.find(([, i]) => i?.method === "POST");
      expect(c).toBeDefined();
      return c!;
    });
    expect(String(post[0])).toMatch(/\/contas-financeiras\/padrao$/);
    expect(JSON.parse(String(post[1]?.body))).toEqual({ projetoId: 3 });
  });
});
