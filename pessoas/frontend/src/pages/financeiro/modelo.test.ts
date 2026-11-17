import { describe, expect, it } from "vitest";
import type { ContaFinanceira, OpcoesFinanceiro } from "@/types/financeiro";
import {
  camposDoLancamento,
  comprovanteValido,
  contasDoProjeto,
  corpoDoLancamento,
  faltando,
  mudancas,
  valorDigitado,
  type CamposDoLancamento,
} from "./modelo";

const OPCOES = {
  statusPorTipo: { entrada: [], saida: [] },
  statusCadastro: { entrada: ["Recebido", "A receber"], saida: ["Pago", "A pagar"] },
  statusConcluidos: ["Pago", "Recebido"],
  statusPendentes: ["A pagar", "A receber"],
  fontesRecurso: ["Doações"],
  formasPagamento: ["PIX"],
  categorias: { entrada: ["Doação PF"], saida: ["Logística"] },
} as unknown as OpcoesFinanceiro;

const CONTAS: ContaFinanceira[] = [
  { id: 1, projetoId: null, nome: "Conta corrente — geral", ativa: true },
  { id: 9, projetoId: 19, nome: "Conta do projeto 19", ativa: true },
  { id: 7, projetoId: 19, nome: "Conta encerrada", ativa: false },
];

const BASE: CamposDoLancamento = {
  tipo: "saida",
  status: "Pago",
  descricao: "Material de oficina",
  valorTexto: "120,50",
  rubrica: "Logística",
  dataISO: "2026-11-17",
  vencimentoISO: "",
  projetoId: "",
  fonteRecurso: "Doações",
  contaFinanceiraId: "1",
  contato: "",
  formaPagamento: "PIX",
  observacoes: "",
};

describe("valorDigitado", () => {
  it("aceita vírgula decimal e separador de milhar", () => {
    expect(valorDigitado("120,50")).toBe(120.5);
    expect(valorDigitado("1.234,56")).toBe(1234.56);
  });

  it("recusa o que não vira número positivo", () => {
    for (const entrada of ["", "0", "-5", "abc", ","]) {
      expect(valorDigitado(entrada)).toBeNull();
    }
  });
});

describe("contasDoProjeto", () => {
  it("sem projeto, só as contas do financeiro geral", () => {
    expect(contasDoProjeto(CONTAS, null).map((c) => c.id)).toEqual([1]);
  });

  it("com projeto, só as daquele projeto — e nunca uma conta inativa", () => {
    expect(contasDoProjeto(CONTAS, 19).map((c) => c.id)).toEqual([9]);
  });
});

describe("faltando", () => {
  it("não acusa nada quando o formulário está completo", () => {
    expect([...faltando(BASE, CONTAS, OPCOES)]).toEqual([]);
  });

  it("acusa a conta quando ela é de outro projeto", () => {
    const campos = { ...BASE, projetoId: "19", contaFinanceiraId: "1" };
    expect(faltando(campos, CONTAS, OPCOES).has("contaFinanceiraId")).toBe(true);
  });

  it("status pendente cobra vencimento, não data efetiva", () => {
    const campos = { ...BASE, status: "A pagar", dataISO: "2026-11-17", vencimentoISO: "" };
    const faltas = faltando(campos, CONTAS, OPCOES);
    expect(faltas.has("vencimentoISO")).toBe(true);
    expect(faltas.has("dataISO")).toBe(false);
  });
});

describe("corpoDoLancamento", () => {
  it("saída vai com valor negativo; é o sinal que distingue do que entra", () => {
    expect(corpoDoLancamento(BASE, OPCOES).valor).toBe(-120.5);
  });

  it("entrada vai positiva", () => {
    expect(corpoDoLancamento({ ...BASE, tipo: "entrada" }, OPCOES).valor).toBe(120.5);
  });

  it("descrição em branco vira rótulo legível, para a listagem não ter linha vazia", () => {
    const corpo = corpoDoLancamento({ ...BASE, descricao: "   " }, OPCOES);
    expect(corpo.descricao).toBe("Despesa — Logística");
  });

  it("pendente manda vencimento e usa ele como data", () => {
    const campos = { ...BASE, status: "A pagar", vencimentoISO: "2026-12-01" };
    const corpo = corpoDoLancamento(campos, OPCOES);
    expect(corpo.dataISO).toBe("2026-12-01");
    expect(corpo.vencimentoISO).toBe("2026-12-01");
  });

  it("concluído manda vencimento nulo", () => {
    expect(corpoDoLancamento(BASE, OPCOES).vencimentoISO).toBeNull();
  });

  it("projeto vazio vira null, não a string vazia", () => {
    expect(corpoDoLancamento(BASE, OPCOES).projetoId).toBeNull();
  });
});

describe("mudancas", () => {
  it("manda só o campo tocado, para não sobrescrever edição alheia", () => {
    const depois = { ...BASE, descricao: "Outro texto" };
    expect(mudancas(BASE, depois, OPCOES)).toEqual({ descricao: "Outro texto" });
  });

  it("nada mudou, nada a enviar", () => {
    expect(mudancas(BASE, { ...BASE }, OPCOES)).toEqual({});
  });
});

describe("camposDoLancamento", () => {
  it("lançamento negativo volta como saída com valor positivo no campo", () => {
    const campos = camposDoLancamento({
      id: 1,
      valor: -120.5,
      dataISO: "2026-11-17",
      vencimentoISO: null,
      descricao: "x",
      rubrica: "Logística",
      status: "Pago",
      projetoId: null,
      contaFinanceiraId: 1,
      fonteRecurso: "Doações",
      formaPagamento: "PIX",
      contato: "",
      observacoes: "",
    } as never);
    expect(campos.tipo).toBe("saida");
    expect(campos.valorTexto).toBe("120,50");
  });
});

describe("comprovanteValido", () => {
  const arquivo = (tipo: string, bytes: number) =>
    Object.defineProperty(new File([""], "c", { type: tipo }), "size", { value: bytes });

  it("aceita PDF, JPEG e PNG dentro de 10 MB", () => {
    for (const t of ["application/pdf", "image/jpeg", "image/png"]) {
      expect(comprovanteValido(arquivo(t, 1024))).toBe(true);
    }
  });

  it("recusa outro tipo e arquivo grande demais", () => {
    expect(comprovanteValido(arquivo("text/csv", 10))).toBe(false);
    expect(comprovanteValido(arquivo("application/pdf", 11 * 1024 * 1024))).toBe(false);
    expect(comprovanteValido(null)).toBe(false);
  });
});

describe("conta já gravada no lançamento", () => {
  it("entra na lista mesmo se não serve mais, senão o lançamento fica impossível de editar", () => {
    // Lançamento feito no projeto 19 com a conta do geral: a conta não serve
    // mais, mas corrigir a descrição não pode ficar barrado por causa dela.
    expect(contasDoProjeto(CONTAS, 19, 1).map((c) => c.id)).toEqual([9, 1]);
    const campos = { ...BASE, projetoId: "19", contaFinanceiraId: "1" };
    expect(faltando(campos, CONTAS, OPCOES, 1).has("contaFinanceiraId")).toBe(false);
  });

  it("mas uma conta qualquer de outro projeto continua recusada", () => {
    const campos = { ...BASE, projetoId: "19", contaFinanceiraId: "1" };
    expect(faltando(campos, CONTAS, OPCOES).has("contaFinanceiraId")).toBe(true);
  });
});
