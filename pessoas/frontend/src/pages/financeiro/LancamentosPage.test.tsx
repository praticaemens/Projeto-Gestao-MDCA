import { afterEach, describe, expect, it, vi } from "vitest";
import { screen } from "@testing-library/react";
import { renderizar, responderApi, responderPorRota } from "@/testes/render";
import LancamentosPage from "@/pages/financeiro/LancamentosPage";
import type { Lancamento, ProjetoFinanceiro } from "@/types/financeiro";

afterEach(() => vi.restoreAllMocks());

const PROJETO: ProjetoFinanceiro = {
  id: 7,
  nome: "Reforço escolar — Mathias Velho",
  tipo: "projeto_da_casa",
  ativo: true,
};

const LANCAMENTO: Lancamento = {
  id: 1,
  tipo: "saida",
  valor: 250.5,
  data: "10/01/2026",
  dataISO: "2026-01-10",
  vencimentoISO: null,
  descricao: "Material de papelaria",
  rubrica: "Material didático",
  categoriaId: 3,
  status: "Pago",
  projetoId: 7,
  contaFinanceiraId: 2,
  conta: "Caixa",
  fonteRecurso: "Doações",
  formaPagamento: "PIX",
  contato: "",
  observacoes: "",
  comprovante: null,
  criadoEm: "2026-01-10T12:00:00Z",
  atualizadoEm: "2026-01-10T12:00:00Z",
};

const paginaDeLancamentos = (itens: Lancamento[]) => ({
  itens,
  total: itens.length,
  pagina: 1,
  tamanho: 100,
  totais: { entradas: 0, saidas: 250.5, saldo: -250.5 },
});

describe("LancamentosPage", () => {
  it("mostra os lançamentos que vieram da API do financeiro", async () => {
    responderPorRota({
      "/lancamentos": { corpo: paginaDeLancamentos([LANCAMENTO]) },
      "/projetos": { corpo: [PROJETO] },
    });
    renderizar(<LancamentosPage />);

    expect(await screen.findByText("Material de papelaria")).toBeInTheDocument();
    // O nome aparece duas vezes: na célula da linha e na opção do filtro.
    expect(screen.getAllByText("Reforço escolar — Mathias Velho").length).toBeGreaterThan(0);
    expect(screen.getByText("Pago")).toBeInTheDocument();
  });

  it("mostra a data do jeito que o banco gravou, sem deslocar o dia", async () => {
    // Regressão do PR #13: `new Date("2026-01-10")` em fuso negativo exibia 09/01.
    responderPorRota({
      "/lancamentos": { corpo: paginaDeLancamentos([LANCAMENTO]) },
      "/projetos": { corpo: [PROJETO] },
    });
    renderizar(<LancamentosPage />);

    expect(await screen.findByText("10/01/2026")).toBeInTheDocument();
    expect(screen.queryByText("09/01/2026")).not.toBeInTheDocument();
  });

  it("saída aparece com sinal negativo", async () => {
    responderPorRota({
      "/lancamentos": { corpo: paginaDeLancamentos([LANCAMENTO]) },
      "/projetos": { corpo: [PROJETO] },
    });
    renderizar(<LancamentosPage />);

    expect(await screen.findByText(/−\s*R\$\s*250,50/)).toBeInTheDocument();
  });

  it("não inventa linha nenhuma quando a API falha", async () => {
    responderApi(500, { erro: { codigo: "erro_interno", mensagem: "boom" } });
    renderizar(<LancamentosPage />);

    expect(await screen.findByText(/Não foi possível carregar os lançamentos/)).toBeInTheDocument();
    expect(screen.queryByText("Material de papelaria")).not.toBeInTheDocument();
  });

  it("diz o que aconteceu quando a conta não tem acesso ao portal", async () => {
    responderApi(403, { erro: { codigo: "sem_permissao", mensagem: "sem acesso" } });
    renderizar(<LancamentosPage />);

    expect(
      await screen.findByText(/Sua conta não tem acesso ao portal financeiro/),
    ).toBeInTheDocument();
  });
});
