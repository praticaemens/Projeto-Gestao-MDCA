import { API_FINANCEIRO } from "./config.js";
import { baixarArquivo, definirToken, requisitar } from "./cliente.js";

const TAMANHO_DA_PAGINA = 500;
const CONTAS_DO_GERAL = ["Conta corrente — Financeiro geral", "Caixa — Financeiro geral"];

const corpoDoLancamento = (l) => ({
  valor: Number(l.valor.toFixed(2)),
  dataISO: l.dataISO,
  vencimentoISO: l.vencimentoISO ?? null,
  descricao: l.descricao,
  rubrica: l.rubrica,
  status: l.status,
  projetoId: l.projetoId ?? null,
  contaFinanceiraId: l.contaFinanceiraId,
  fonteRecurso: l.fonteRecurso,
  formaPagamento: l.formaPagamento,
  contato: l.contato ?? "",
  observacoes: l.observacoes ?? "",
});

async function listarLancamentos() {
  const itens = [];
  for (let pagina = 1; ; pagina += 1) {
    const resposta = await requisitar(`${API_FINANCEIRO}/lancamentos?tamanho=${TAMANHO_DA_PAGINA}&pagina=${pagina}`);
    itens.push(...resposta.itens);
    if (itens.length >= resposta.total || resposta.itens.length === 0) return itens;
  }
}

/** Carga do portal financeiro, com o token do login de pessoas já definido
    (`api/pessoas.js::entrar`). As permissões daqui são as do financeiro. */
export async function carregar() {
  const eu = await requisitar(`${API_FINANCEIRO}/auth/eu`);
  if (!eu.permissoes.ver) return { permissoes: eu.permissoes, contasFinanceiras: [], lancamentos: [], categorias: { entrada: [], saida: [] }, projetos: [] };
  const [contasFinanceiras, lancamentos, categorias, projetos] = await Promise.all([
    requisitar(`${API_FINANCEIRO}/contas-financeiras`),
    listarLancamentos(),
    buscarCategoriasAtivas(),
    requisitar(`${API_FINANCEIRO}/projetos?apenas_ativos=false`),
  ]);
  return {
    permissoes: eu.permissoes,
    contasFinanceiras,
    lancamentos,
    // Categorias ativas do banco, por tipo — as listas dos formulários e filtros.
    categorias,
    // A lista financeira vem do servidor, que aplica o vínculo de projeto atual.
    projetos,
  };
}

export async function buscarCategoriasAtivas() {
  const opcoes = await requisitar(`${API_FINANCEIRO}/opcoes`);
  return opcoes.categorias;
}

export function listarCategorias(incluirInativas) {
  const filtro = incluirInativas ? "?incluir_inativas=true" : "";
  return requisitar(`${API_FINANCEIRO}/categorias${filtro}`);
}

export const criarCategoria = (corpo) => requisitar(`${API_FINANCEIRO}/categorias`, { metodo: "POST", corpo });
export const editarCategoria = (id, corpo) => requisitar(`${API_FINANCEIRO}/categorias/${id}`, { metodo: "PATCH", corpo });

/** Concessões financeiras da conta, separadas dos papéis mantidos por Pessoas. */
export const listarAcessos = () => requisitar(`${API_FINANCEIRO}/acessos`);
export const concederAcesso = (usuarioId, papeis) => requisitar(`${API_FINANCEIRO}/acessos/${usuarioId}`, { metodo: "PUT", corpo: { papeis } });
export const revogarAcesso = (usuarioId) => requisitar(`${API_FINANCEIRO}/acessos/${usuarioId}`, { metodo: "DELETE" });

export function sair() { definirToken(null); }

/** Grava o lançamento e depois o arquivo. Se só o arquivo falhar, o lançamento já existe. */
export async function criarLancamento(novo) {
  const corpo = corpoDoLancamento(novo);
  if (novo.confirmarExcesso === true) corpo.confirmarExcesso = true;
  const criado = await requisitar(`${API_FINANCEIRO}/lancamentos`, { metodo: "POST", corpo });
  if (!novo.comprovante) return { lancamento: criado };
  try {
    return { lancamento: await enviarComprovante(criado.id, novo.comprovante) };
  } catch (erroComprovante) {
    return { lancamento: criado, erroComprovante };
  }
}

/** Edição parcial: manda só os campos que mudaram, para não regravar o que a pessoa não tocou. */
export function camposAlterados(alterado, original) {
  const novo = corpoDoLancamento(alterado);
  const antigo = corpoDoLancamento(original);
  return Object.fromEntries(Object.entries(novo).filter(([campo, valor]) => valor !== antigo[campo]));
}

export async function salvarLancamento(alterado, original) {
  const mudancas = camposAlterados(alterado, original);
  const salvo = Object.keys(mudancas).length
    ? await requisitar(`${API_FINANCEIRO}/lancamentos/${alterado.id}`, { metodo: "PATCH", corpo: mudancas })
    : original;
  try {
    if (alterado.comprovante instanceof File) return { lancamento: await enviarComprovante(salvo.id, alterado.comprovante) };
    if (!alterado.comprovante && original.comprovante) {
      return { lancamento: await requisitar(`${API_FINANCEIRO}/lancamentos/${salvo.id}/comprovante`, { metodo: "DELETE" }) };
    }
  } catch (erroComprovante) {
    return { lancamento: salvo, erroComprovante };
  }
  return { lancamento: salvo };
}

/** Total por rubrica, calculado no servidor com todas as categorias do banco. */
export const buscarPrestacaoContas = (mes) => {
  if (!mes) return requisitar(`${API_FINANCEIRO}/prestacao-contas`);
  const [ano, numeroMes] = mes.split("-").map(Number);
  const inicio = `${mes}-01`;
  const fim = `${mes}-${String(new Date(ano, numeroMes, 0).getDate()).padStart(2, "0")}`;
  return requisitar(`${API_FINANCEIRO}/prestacao-contas?modo=mensal&inicio=${inicio}&fim=${fim}&projeto=todos`);
};
export const buscarAuditoria = (pagina, tamanho) => requisitar(`${API_FINANCEIRO}/auditoria?pagina=${pagina}&tamanho=${tamanho}`);

export async function listarTodaAuditoria() {
  const itens = [];
  const tamanho = 200;
  for (let pagina = 1; ; pagina += 1) {
    const resposta = await buscarAuditoria(pagina, tamanho);
    const lote = resposta?.itens || [];
    itens.push(...lote);
    if (itens.length >= (resposta?.total ?? 0) || lote.length === 0) return itens;
  }
}

/** Resumo patrimonial consolidado (contas + inventário ativo). Retorna null em erro ou acesso negado. */
export async function carregarResumoPatrimonio({ projeto, referencia } = {}) {
  const params = new URLSearchParams();
  if (projeto !== undefined && projeto !== null && projeto !== "") params.set("projeto", String(projeto));
  if (referencia) params.set("referencia", referencia);
  const query = params.toString() ? `?${params.toString()}` : "";
  try {
    return await requisitar(`${API_FINANCEIRO}/patrimonio/resumo${query}`);
  } catch {
    return null;
  }
}

export const excluirLancamento = (id) => requisitar(`${API_FINANCEIRO}/lancamentos/${id}`, { metodo: "DELETE" });
export const restaurarLancamento = (id) => requisitar(`${API_FINANCEIRO}/lancamentos/${id}/restaurar`, { metodo: "POST" });

function enviarComprovante(id, arquivo) {
  return requisitar(`${API_FINANCEIRO}/lancamentos/${id}/comprovante`, { metodo: "PUT", arquivo });
}

export async function baixarComprovante(lancamentoId, nome) {
  const blob = await baixarArquivo(`${API_FINANCEIRO}/lancamentos/${lancamentoId}/comprovante`);
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = nome;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Projeto novo ou financeiro geral ainda sem conta: cria as padrão, como a tela fazia ao criar projeto. */
export async function criarContasPadrao(projetoId) {
  if (projetoId) {
    return requisitar(`${API_FINANCEIRO}/contas-financeiras/padrao`, { metodo: "POST", corpo: { projetoId } });
  }
  const criadas = [];
  for (const nome of CONTAS_DO_GERAL) {
    criadas.push(await requisitar(`${API_FINANCEIRO}/contas-financeiras`, { metodo: "POST", corpo: { nome } }));
  }
  return criadas;
}
