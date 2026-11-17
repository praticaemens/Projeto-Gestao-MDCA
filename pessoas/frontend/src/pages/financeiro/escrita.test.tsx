import { afterEach, describe, expect, it, vi } from "vitest";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderizar } from "@/testes/render";
import LancamentosPage from "./LancamentosPage";

afterEach(() => vi.restoreAllMocks());

const json = (status: number, corpo: unknown) =>
  new Response(JSON.stringify(corpo), { status, headers: { "Content-Type": "application/json" } });

const OPCOES = {
  statusPorTipo: { entrada: ["Recebido"], saida: ["Pago"] },
  statusCadastro: { entrada: ["Recebido", "A receber"], saida: ["Pago", "A pagar"] },
  statusConcluidos: ["Pago", "Recebido"],
  statusPendentes: ["A pagar", "A receber"],
  fontesRecurso: ["Doações"],
  formasPagamento: ["PIX"],
  categorias: { entrada: ["Doação PF"], saida: ["Logística"] },
};

const CONTAS = [{ id: 1, projetoId: null, nome: "Conta corrente — geral", ativa: true }];
const PROJETOS = [{ id: 19, nome: "Clube de leitura", tipo: "projeto_da_casa", ativo: true }];

const LANCAMENTO = {
  id: 3,
  tipo: "saida",
  valor: -20,
  data: "17/11",
  dataISO: "2026-11-17",
  vencimentoISO: null,
  descricao: "Transporte da oficina",
  rubrica: "Logística",
  categoriaId: 2,
  status: "Pago",
  projetoId: 19,
  contaFinanceiraId: 1,
  conta: "Conta corrente — geral",
  fonteRecurso: "Doações",
  formaPagamento: "PIX",
  contato: "",
  observacoes: "",
  comprovante: null,
  criadoEm: "2026-11-17T12:00:00Z",
  atualizadoEm: "2026-11-17T12:00:00Z",
};

const LISTA = {
  itens: [LANCAMENTO],
  total: 1,
  pagina: 1,
  tamanho: 100,
  totais: { entradas: 0, saidas: -20, saldo: -20 },
};

interface Chamada {
  metodo: string;
  url: string;
  corpo: unknown;
}

/**
 * Responde os GETs da tela e registra toda escrita, para os testes poderem
 * afirmar o que foi parar na rede — que é o contrato de verdade com o outro
 * time.
 */
function simular({
  podeLancar = true,
  aoEscrever = () => json(200, LANCAMENTO),
}: {
  podeLancar?: boolean;
  aoEscrever?: (c: Chamada) => Response;
} = {}) {
  const chamadas: Chamada[] = [];
  vi.spyOn(globalThis, "fetch").mockImplementation((entrada, init) => {
    const url = String(entrada instanceof Request ? entrada.url : entrada);
    const metodo = init?.method ?? "GET";

    if (metodo !== "GET") {
      let corpo: unknown;
      if (init?.body instanceof FormData) corpo = { arquivo: init.body.get("arquivo") };
      else if (init?.body) corpo = JSON.parse(String(init.body));
      const chamada = { metodo, url, corpo };
      chamadas.push(chamada);
      return Promise.resolve(aoEscrever(chamada));
    }

    if (url.includes("/auth/eu"))
      return Promise.resolve(
        json(200, {
          id: 10,
          nome: "Tesouraria",
          email: "t@exemplo.mdca",
          papeis: ["admin"],
          papelFinanceiro: null,
          permissoes: { ver: true, lancar: podeLancar, prestacaoContas: true, administrar: false },
        }),
      );
    if (url.includes("/contas-financeiras")) return Promise.resolve(json(200, CONTAS));
    if (url.includes("/opcoes")) return Promise.resolve(json(200, OPCOES));
    if (url.includes("/projetos")) return Promise.resolve(json(200, PROJETOS));
    if (url.includes("/lancamentos")) return Promise.resolve(json(200, LISTA));
    return Promise.resolve(json(200, []));
  });
  return chamadas;
}

/** Preenche o mínimo que o formulário exige para uma saída paga. */
async function preencherSaida(dialogo: HTMLElement) {
  await userEvent.type(within(dialogo).getByLabelText(/Valor/), "120,50");
  await userEvent.selectOptions(within(dialogo).getByLabelText("Categoria"), "Logística");
  await userEvent.selectOptions(within(dialogo).getByLabelText("Fonte de recursos"), "Doações");
  await userEvent.selectOptions(
    within(dialogo).getByLabelText("Conta de saída"),
    "Conta corrente — geral",
  );
  await userEvent.selectOptions(within(dialogo).getByLabelText("Forma de pagamento"), "PIX");
}

describe("Lançamentos — escrita", () => {
  it("esconde 'Novo lançamento' de quem o backend do financeiro não deixa lançar", async () => {
    simular({ podeLancar: false });
    renderizar(<LancamentosPage />, { papeis: ["admin"] });

    expect(await screen.findByText("Transporte da oficina")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Novo lançamento" })).not.toBeInTheDocument();
  });

  it("registra a saída com valor NEGATIVO — é o sinal que separa saída de entrada", async () => {
    const chamadas = simular();
    renderizar(<LancamentosPage />, { papeis: ["admin"] });

    await userEvent.click(await screen.findByRole("button", { name: "Novo lançamento" }));
    const dialogo = await screen.findByRole("dialog");
    await preencherSaida(dialogo);
    await userEvent.click(within(dialogo).getByRole("button", { name: "Registrar lançamento" }));

    const post = chamadas.find((c) => c.metodo === "POST");
    expect(post).toBeDefined();
    expect(post!.url).toContain("/lancamentos");
    expect(post!.corpo).toMatchObject({
      valor: -120.5,
      rubrica: "Logística",
      formaPagamento: "PIX",
      contaFinanceiraId: 1,
      projetoId: null,
    });
  });

  it("não envia nada enquanto falta campo, e aponta qual", async () => {
    const chamadas = simular();
    renderizar(<LancamentosPage />, { papeis: ["admin"] });

    await userEvent.click(await screen.findByRole("button", { name: "Novo lançamento" }));
    const dialogo = await screen.findByRole("dialog");
    await userEvent.click(within(dialogo).getByRole("button", { name: "Registrar lançamento" }));

    expect(chamadas.filter((c) => c.metodo === "POST")).toHaveLength(0);
    expect(await within(dialogo).findByText("Informe um valor maior que zero.")).toBeInTheDocument();
    expect(within(dialogo).getByText("Selecione uma categoria.")).toBeInTheDocument();
  });

  it("comprovante que falha NÃO desfaz o lançamento já gravado", async () => {
    const chamadas = simular({
      aoEscrever: (c) =>
        c.metodo === "PUT"
          ? json(413, { erro: { codigo: "arquivo_grande", mensagem: "Arquivo grande demais." } })
          : json(200, LANCAMENTO),
    });
    renderizar(<LancamentosPage />, { papeis: ["admin"] });

    await userEvent.click(await screen.findByRole("button", { name: "Novo lançamento" }));
    const dialogo = await screen.findByRole("dialog");
    await preencherSaida(dialogo);
    await userEvent.upload(
      within(dialogo).getByLabelText(/Comprovante/),
      new File(["x"], "nota.pdf", { type: "application/pdf" }),
    );
    await userEvent.click(within(dialogo).getByRole("button", { name: "Registrar lançamento" }));

    // O POST aconteceu e não há nenhum DELETE desfazendo: o lançamento fica.
    expect(chamadas.filter((c) => c.metodo === "POST")).toHaveLength(1);
    expect(chamadas.filter((c) => c.metodo === "PUT")).toHaveLength(1);
    expect(chamadas.filter((c) => c.metodo === "DELETE")).toHaveLength(0);
  });

  it("clicar na linha abre o painel; sem permissão ele vem sem botão de salvar", async () => {
    simular({ podeLancar: false });
    renderizar(<LancamentosPage />, { papeis: ["admin"] });

    await userEvent.click(await screen.findByText("Transporte da oficina"));
    const painel = await screen.findByRole("dialog", { name: "Lançamento" });

    expect(within(painel).getByLabelText("Categoria")).toBeDisabled();
    expect(within(painel).queryByRole("button", { name: /Salvar/ })).not.toBeInTheDocument();
    expect(within(painel).queryByRole("button", { name: "Excluir" })).not.toBeInTheDocument();
  });

  it("editar manda PATCH só com o campo mexido", async () => {
    const chamadas = simular();
    renderizar(<LancamentosPage />, { papeis: ["admin"] });

    await userEvent.click(await screen.findByText("Transporte da oficina"));
    const painel = await screen.findByRole("dialog", { name: "Lançamento" });
    const descricao = within(painel).getByLabelText(/Descrição/);
    await userEvent.clear(descricao);
    await userEvent.type(descricao, "Transporte — ida e volta");
    await userEvent.click(within(painel).getByRole("button", { name: "Salvar alteração" }));

    const patch = chamadas.find((c) => c.metodo === "PATCH");
    expect(patch).toBeDefined();
    expect(patch!.corpo).toEqual({ descricao: "Transporte — ida e volta" });
  });
});
