import { API_FINANCEIRO } from "./config.js";
import { requisitar } from "./cliente.js";

export function buscarOrcamentos({ exercicio, projeto } = {}) {
  const params = new URLSearchParams();
  if (exercicio) params.set("exercicio", String(exercicio));
  if (projeto !== undefined && projeto !== null && projeto !== "") params.set("projeto", String(projeto));
  return requisitar(`${API_FINANCEIRO}/orcamentos${params.size ? `?${params}` : ""}`);
}

export const criarOrcamento = (corpo) => requisitar(`${API_FINANCEIRO}/orcamentos`, { metodo: "POST", corpo });
export const editarOrcamento = (id, corpo) => requisitar(`${API_FINANCEIRO}/orcamentos/${id}`, { metodo: "PATCH", corpo });

/** Avaliação autoritativa antes do POST de lançamento. O servidor revalida o
 * excesso no POST para cobrir concorrência e só aceita confirmação explícita. */
export const avaliarExcessoOrcamento = (corpo) => requisitar(`${API_FINANCEIRO}/orcamentos/avaliar-lancamento`, { metodo: "POST", corpo });

export async function listarLancamentosOrcamento({ projetoId, categoria, exercicio }) {
  const params = new URLSearchParams({
    projeto: String(projetoId), tipo: "saida", inicio: `${exercicio}-01-01`, fim: `${exercicio}-12-31`,
    tamanho: "500", pagina: "1",
  });
  if (categoria) params.set("categoria", categoria);
  const itens = [];
  for (let pagina = 1; ; pagina += 1) {
    params.set("pagina", String(pagina));
    const resposta = await requisitar(`${API_FINANCEIRO}/lancamentos?${params}`);
    itens.push(...resposta.itens);
    if (itens.length >= resposta.total || resposta.itens.length === 0) return itens.filter((i) => ["Pago", "A pagar", "Vencido"].includes(i.status));
  }
}

export function payloadAvaliacaoLancamento({ projetoId, categoriaId, dataISO, valor }) {
  return { projetoId: Number(projetoId), categoriaId: Number(categoriaId), exercicio: Number(String(dataISO).slice(0, 4)), valor: Math.abs(Number(valor)) };
}

export async function avaliarLancamentoParaOrcamento(dados) {
  return avaliarExcessoOrcamento(payloadAvaliacaoLancamento(dados));
}

export function devePedirConfirmacao(avaliacao) {
  return Boolean(avaliacao?.excede && avaliacao?.requerConfirmacao);
}

export function valorConsumidoDoOrcamento({ limite, consumo }) {
  if (limite == null || consumo == null) return null;
  return Math.max(0, Number(limite) - Number(consumo));
}
