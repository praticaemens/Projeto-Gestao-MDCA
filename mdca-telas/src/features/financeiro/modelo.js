import { intervaloPeriodo, isoDeDM } from "../../lib/datas.js";

export const arquivoComprovanteValido = (arquivo) => ["application/pdf", "image/jpeg", "image/png"].includes(arquivo?.type) && arquivo.size <= 10 * 1024 * 1024;

export const MESES_CURTOS = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];
export const LANCAMENTO_CONCLUIDO = new Set(["Pago", "Recebido"]);
export const dataFinanceira = (l) => l.dataISO || isoDeDM(l.data);
export const filtrarLancamentosPorCampos = (registros, filtros) => {
  const [inicio, fim] = intervaloPeriodo(filtros.periodo);
  return registros
    .filter((l) => filtros.projeto === "todos" || String(l.projetoId ?? "geral") === filtros.projeto)
    .filter((l) => filtros.conta === "todas" || String(l.contaFinanceiraId) === filtros.conta)
    .filter((l) => filtros.tipo === "todos" || (filtros.tipo === "entrada" ? l.valor > 0 : l.valor < 0))
    .filter((l) => filtros.status === "todos" || l.status === filtros.status)
    .filter((l) => filtros.categoria === "todas" || l.rubrica === filtros.categoria)
    .filter((l) => filtros.fonte === "todas" || l.fonteRecurso === filtros.fonte)
    .filter((l) => filtros.pagamento === "todas" || l.formaPagamento === filtros.pagamento)
    .filter((l) => !inicio || dataFinanceira(l) >= inicio)
    .filter((l) => !fim || dataFinanceira(l) <= fim);
};
export const eixoBRL = (valor) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", notation: "compact", maximumFractionDigits: 0 }).format(valor);
