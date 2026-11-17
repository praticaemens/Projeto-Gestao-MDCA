import type { Lancamento, OpcoesFinanceiro, ContaFinanceira } from "@/types/financeiro";

/**
 * Regras do formulário de lançamento, fora do componente para poderem ser
 * testadas sem montar tela.
 */

/** O backend aceita estes três tipos; 10 MB é o teto deles. */
const TIPOS_DE_COMPROVANTE = ["application/pdf", "image/jpeg", "image/png"];
export const TAMANHO_MAXIMO_COMPROVANTE = 10 * 1024 * 1024;

export function comprovanteValido(arquivo: File | null | undefined): boolean {
  if (!arquivo) return false;
  return TIPOS_DE_COMPROVANTE.includes(arquivo.type) && arquivo.size <= TAMANHO_MAXIMO_COMPROVANTE;
}

/**
 * Conta financeira é por projeto. Sem projeto escolhido, só as contas do
 * "financeiro geral" (`projetoId` nulo) servem — lançar numa conta de outro
 * projeto é o erro que a conferência de prestação de contas paga depois.
 *
 * `contaAtual` é a conta que o lançamento JÁ tem, e entra na lista mesmo que
 * não sirva mais (conta desativada, ou projeto trocado depois do lançamento).
 * Sem isso, abrir um lançamento antigo e corrigir a descrição seria barrado
 * por um campo que ninguém tocou — e sem nenhuma forma de desbloquear.
 */
export function contasDoProjeto(
  contas: ContaFinanceira[],
  projetoId: number | null,
  contaAtual?: number,
): ContaFinanceira[] {
  const servem = contas.filter((c) => c.ativa && (c.projetoId ?? null) === (projetoId ?? null));
  if (contaAtual === undefined || servem.some((c) => c.id === contaAtual)) return servem;
  const herdada = contas.find((c) => c.id === contaAtual);
  return herdada ? [...servem, herdada] : servem;
}

/** "A pagar"/"A receber" usam data de vencimento; o resto, data efetiva. */
export function ehPendente(status: string, opcoes: OpcoesFinanceiro | undefined): boolean {
  return (opcoes?.statusPendentes ?? []).includes(status);
}

/**
 * "1234,56" → 1234.56. Devolve `null` para o que não vira número positivo,
 * para a tela poder dizer o que está errado em vez de mandar NaN ao servidor.
 */
export function valorDigitado(texto: string): number | null {
  const n = Number(String(texto).replace(/\./g, "").replace(",", "."));
  return Number.isFinite(n) && n > 0 ? Number(n.toFixed(2)) : null;
}

export interface CamposDoLancamento {
  tipo: "entrada" | "saida";
  status: string;
  descricao: string;
  valorTexto: string;
  rubrica: string;
  dataISO: string;
  vencimentoISO: string;
  projetoId: string;
  fonteRecurso: string;
  contaFinanceiraId: string;
  contato: string;
  formaPagamento: string;
  observacoes: string;
}

/** Campos que faltam. Vazio = pode enviar. */
export function faltando(
  campos: CamposDoLancamento,
  contas: ContaFinanceira[],
  opcoes: OpcoesFinanceiro | undefined,
  contaAtual?: number,
): Set<keyof CamposDoLancamento> {
  const pendente = ehPendente(campos.status, opcoes);
  const data = pendente ? campos.vencimentoISO : campos.dataISO;
  const projetoId = campos.projetoId === "" ? null : Number(campos.projetoId);
  const contaServe = contasDoProjeto(contas, projetoId, contaAtual).some(
    (c) => String(c.id) === campos.contaFinanceiraId,
  );

  const faltas = new Set<keyof CamposDoLancamento>();
  if (valorDigitado(campos.valorTexto) === null) faltas.add("valorTexto");
  if (!campos.rubrica) faltas.add("rubrica");
  if (!data) faltas.add(pendente ? "vencimentoISO" : "dataISO");
  if (!campos.fonteRecurso) faltas.add("fonteRecurso");
  if (!campos.formaPagamento) faltas.add("formaPagamento");
  if (!contaServe) faltas.add("contaFinanceiraId");
  return faltas;
}

/**
 * Campos → corpo da API.
 *
 * O sinal do valor é o que distingue entrada de saída na tabela `lancamento`:
 * saída é negativa. A descrição em branco vira um rótulo legível, porque a
 * listagem fica ilegível com linhas sem descrição.
 */
export function corpoDoLancamento(
  campos: CamposDoLancamento,
  opcoes: OpcoesFinanceiro | undefined,
): Record<string, unknown> {
  const pendente = ehPendente(campos.status, opcoes);
  const data = pendente ? campos.vencimentoISO : campos.dataISO;
  const valor = valorDigitado(campos.valorTexto) ?? 0;

  return {
    valor: campos.tipo === "saida" ? -valor : valor,
    dataISO: data,
    vencimentoISO: pendente ? campos.vencimentoISO : null,
    descricao:
      campos.descricao.trim() ||
      `${campos.tipo === "saida" ? "Despesa" : "Entrada"} — ${campos.rubrica}`,
    rubrica: campos.rubrica,
    status: campos.status,
    projetoId: campos.projetoId === "" ? null : Number(campos.projetoId),
    contaFinanceiraId: Number(campos.contaFinanceiraId),
    fonteRecurso: campos.fonteRecurso,
    formaPagamento: campos.formaPagamento,
    contato: campos.contato.trim(),
    observacoes: campos.observacoes.trim(),
  };
}

/** Lançamento existente → campos do formulário, para a edição. */
export function camposDoLancamento(l: Lancamento): CamposDoLancamento {
  return {
    tipo: l.valor < 0 ? "saida" : "entrada",
    status: l.status,
    descricao: l.descricao,
    valorTexto: String(Math.abs(l.valor).toFixed(2)).replace(".", ","),
    rubrica: l.rubrica,
    dataISO: l.dataISO,
    vencimentoISO: l.vencimentoISO ?? "",
    projetoId: l.projetoId === null ? "" : String(l.projetoId),
    fonteRecurso: l.fonteRecurso,
    contaFinanceiraId: String(l.contaFinanceiraId),
    contato: l.contato ?? "",
    formaPagamento: l.formaPagamento,
    observacoes: l.observacoes ?? "",
  };
}

/**
 * Só o que mudou, para o PATCH.
 *
 * Mandar o corpo inteiro funcionaria, mas sobrescreveria campo que outra
 * pessoa alterou enquanto este painel estava aberto. Enviando só o que foi
 * tocado, duas edições em campos diferentes convivem.
 */
export function mudancas(
  antes: CamposDoLancamento,
  depois: CamposDoLancamento,
  opcoes: OpcoesFinanceiro | undefined,
): Record<string, unknown> {
  const a = corpoDoLancamento(antes, opcoes);
  const b = corpoDoLancamento(depois, opcoes);
  return Object.fromEntries(Object.entries(b).filter(([chave, valor]) => valor !== a[chave]));
}
