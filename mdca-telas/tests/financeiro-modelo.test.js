import { arquivoComprovanteValido, filtrarLancamentosPorCampos } from "../src/features/financeiro/modelo.js";

const registros = [
  { id: 1, dataISO: "2026-07-10", projetoId: 1, contaFinanceiraId: 11, valor: -120, status: "Pago", rubrica: "Material didático", fonteRecurso: "Doações", formaPagamento: "PIX" },
  { id: 2, dataISO: "2026-07-20", projetoId: 1, contaFinanceiraId: 12, valor: 200, status: "Recebido", rubrica: "Doação PF", fonteRecurso: "Doações", formaPagamento: "Transferência" },
  { id: 3, dataISO: "2026-08-05", projetoId: 2, contaFinanceiraId: 21, valor: -80, status: "A pagar", rubrica: "Logística", fonteRecurso: "Recursos próprios", formaPagamento: "PIX" },
];

const filtros = {
  projeto: "todos", conta: "todas", tipo: "todos", status: "todos", categoria: "todas",
  fonte: "todas", pagamento: "todas", periodo: { tipo: "todos" },
};

test("combina filtros financeiros e respeita as datas do período", () => {
  const resultado = filtrarLancamentosPorCampos(registros, {
    ...filtros,
    projeto: "1", conta: "11", tipo: "saida", status: "Pago", categoria: "Material didático",
    fonte: "Doações", pagamento: "PIX",
    periodo: { tipo: "personalizado", inicio: "2026-07-01", fim: "2026-07-15" },
  });
  expect(resultado.map(({ id }) => id)).toEqual([1]);
  expect(filtrarLancamentosPorCampos(registros, { ...filtros, tipo: "entrada" }).map(({ id }) => id)).toEqual([2]);
  expect(filtrarLancamentosPorCampos(registros, { ...filtros, periodo: { tipo: "mes", mes: "2026-08" } }).map(({ id }) => id)).toEqual([3]);
});

test("aceita apenas comprovantes PDF ou imagem de até 10 MB", () => {
  const limite = 10 * 1024 * 1024;
  expect(arquivoComprovanteValido({ type: "application/pdf", size: limite })).toBe(true);
  expect(arquivoComprovanteValido({ type: "image/png", size: 100 })).toBe(true);
  expect(arquivoComprovanteValido({ type: "application/pdf", size: limite + 1 })).toBe(false);
  expect(arquivoComprovanteValido({ type: "text/plain", size: 100 })).toBe(false);
  expect(arquivoComprovanteValido(undefined)).toBe(false);
});
