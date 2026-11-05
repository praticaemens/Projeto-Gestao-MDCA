import { dataLocalISO, hoje } from "../lib/datas.js";

const CONTAS_FINANCEIRAS_INICIAIS = [
  { id: 1, projetoId: 1, nome: "Conta corrente — Reforço escolar" },
  { id: 2, projetoId: 1, nome: "Poupança — Reforço escolar" },
  { id: 3, projetoId: 1, nome: "Caixa — Reforço escolar" },
  { id: 4, projetoId: 2, nome: "Conta corrente — Oficina de música" },
  { id: 5, projetoId: 2, nome: "Poupança — Oficina de música" },
  { id: 6, projetoId: 2, nome: "Caixa — Oficina de música" },
  { id: 7, projetoId: 3, nome: "Conta corrente — Acolhimento" },
  { id: 8, projetoId: 3, nome: "Caixa — Acolhimento" },
  { id: 9, projetoId: null, nome: "Conta corrente — Financeiro geral" },
  { id: 10, projetoId: null, nome: "Caixa — Financeiro geral" },
];
const contasDoProjeto = (contas, projetoId) => contas.filter((conta) => conta.projetoId === (projetoId ? Number(projetoId) : null));

const ANO_ATUAL_DEMO = new Date().getFullYear();
const MES_ATUAL_DEMO = new Date().getMonth() + 1;
const RUBRICAS_DESPESA_DEMO = ["Material didático", "Logística", "Atividades", "Manutenção", "Serviços"];
const DESCRICOES_DESPESA_DEMO = ["Materiais para oficinas", "Transporte de participantes", "Atividades do projeto", "Manutenção do espaço", "Serviços de apoio"];
// Lançamentos da própria lista alimentam os gráficos; cada mês tem datas, projetos e rubricas diferentes.
const LANCAMENTOS_HISTORICOS_DEMO = [ANO_ATUAL_DEMO - 2, ANO_ATUAL_DEMO - 1, ANO_ATUAL_DEMO].flatMap((ano, indiceAno) =>
  Array.from({ length: ano === ANO_ATUAL_DEMO ? MES_ATUAL_DEMO : 12 }, (_, indiceMes) => {
    const mes = indiceMes + 1;
    const mm = String(mes).padStart(2, "0");
    const atual = ano === ANO_ATUAL_DEMO && mes === MES_ATUAL_DEMO;
    const dias = atual ? [1, 2, 3, 5, 6, 7] : [2, 5, 8, 13, 21, 25];
    const modelos = [
      { descricao: "Doação mensal — Instituto Aurora", rubrica: "Doação PJ", valor: 5200 + indiceAno * 700 + indiceMes * 180, projetoId: 1 },
      { descricao: DESCRICOES_DESPESA_DEMO[indiceMes % 5], rubrica: RUBRICAS_DESPESA_DEMO[indiceMes % 5], valor: -(1700 + indiceAno * 160 + indiceMes * 85), projetoId: 1 },
      { descricao: "Doações da comunidade", rubrica: "Doação PF", valor: 2600 + indiceAno * 350 + ((indiceMes * 290) % 1500), projetoId: 2 },
      { descricao: DESCRICOES_DESPESA_DEMO[(indiceMes + 1) % 5], rubrica: RUBRICAS_DESPESA_DEMO[(indiceMes + 1) % 5], valor: -(1200 + indiceAno * 130 + ((indiceMes * 175) % 950)), projetoId: 2 },
      { descricao: "Apoio institucional ao projeto", rubrica: "Doação PJ", valor: 1900 + indiceAno * 260 + ((indiceMes * 235) % 1100), projetoId: 3 },
      { descricao: DESCRICOES_DESPESA_DEMO[(indiceMes + 2) % 5], rubrica: RUBRICAS_DESPESA_DEMO[(indiceMes + 2) % 5], valor: -(900 + indiceAno * 110 + ((indiceMes * 145) % 800)), projetoId: 3 },
    ];
    return modelos.flatMap((modelo, indice) => {
      if (atual && dias[indice] > new Date().getDate()) return [];
      const dd = String(dias[indice]).padStart(2, "0");
      return [{ ...modelo, id: 2000 + indiceAno * 1000 + mes * 10 + indice, data: `${dd}/${mm}`, dataISO: `${ano}-${mm}-${dd}`, status: modelo.valor > 0 ? "Recebido" : "Pago" }];
    });
  }).flat()
);

const PENDENCIAS_DEMO = [
  { id: 1301, dias: 2, descricao: "Material para oficinas", rubrica: "Material didático", valor: -1450, projetoId: 1, status: "A pagar" },
  { id: 1302, dias: 5, descricao: "Doação — campanha do mês", rubrica: "Doação PF", valor: 2800, projetoId: 2, status: "A receber" },
  { id: 1303, dias: 9, descricao: "Transporte das atividades", rubrica: "Logística", valor: -690, projetoId: 3, status: "A pagar" },
].map((p) => {
  const vencimento = new Date();
  vencimento.setDate(vencimento.getDate() + p.dias);
  return { ...p, data: hoje(), dataISO: dataLocalISO(), vencimentoISO: dataLocalISO(vencimento) };
});

const LANCAMENTOS_INICIAIS = [
  { id: 1, data: "03/07", dataISO: "2026-07-03", descricao: "Kit escolar — 120 unidades", rubrica: "Material didático", status: "Pago", valor: -4320, projetoId: 1 },
  { id: 2, data: "08/07", dataISO: "2026-07-08", descricao: "Doação recorrente — Instituto Aurora", rubrica: "Doação PJ", status: "Recebido", valor: 12000, projetoId: 1 },
  { id: 3, data: "15/07", dataISO: "2026-07-15", descricao: "Transporte — visita de campo", rubrica: "Logística", status: "Aguardando NF", valor: -860, projetoId: 3 },
  { id: 4, data: "22/07", dataISO: "2026-07-22", descricao: "Reembolso — oficina de música", rubrica: "Atividades", status: "Vencido", valor: -1175.4, projetoId: 2 },
  { id: 5, data: "25/07", dataISO: "2026-07-25", descricao: "Doação — campanha de inverno", rubrica: "Doação PF", status: "Recebido", valor: 3200, projetoId: 2 },
  { id: 6, data: "27/07", dataISO: "2026-07-27", descricao: "Manutenção — sede administrativa", rubrica: "Manutenção", status: "Pago", valor: -980, projetoId: 2 },
  { id: 7, data: "29/07", dataISO: "2026-07-29", descricao: "Kit de higiene — 80 unidades", rubrica: "Material didático", status: "Aguardando NF", valor: -1540, projetoId: 3 },
  { id: 8, data: "31/07", dataISO: "2026-07-31", descricao: "Consultoria contábil", rubrica: "Serviços", status: "Pago", valor: -2100, projetoId: 1 },
  ...LANCAMENTOS_HISTORICOS_DEMO,
  ...PENDENCIAS_DEMO,
].map((lancamento) => {
  const contas = contasDoProjeto(CONTAS_FINANCEIRAS_INICIAIS, lancamento.projetoId);
  return {
    ...lancamento,
    contaFinanceiraId: contas[lancamento.id % contas.length]?.id,
    fonteRecurso: lancamento.valor > 0 ? "Doações" : "Recursos próprios",
    formaPagamento: lancamento.valor > 0 ? "PIX" : "Transferência",
  };
});

const STATUS_GASTO = ["Pago", "A pagar", "Aguardando NF", "Vencido"];
const STATUS_ENTRADA = ["Recebido", "A receber", "Vencido"];
const STATUS_LANCAMENTO = [...new Set([...STATUS_GASTO, ...STATUS_ENTRADA])];
const CATEGORIAS_SAIDA = ["Material didático", "Logística", "Atividades", "Manutenção", "Serviços"];
const CATEGORIAS_ENTRADA = ["Doação PJ", "Doação PF", "Eventos", "Editais e convênios", "Outras entradas"];
const RUBRICAS = [...CATEGORIAS_SAIDA, ...CATEGORIAS_ENTRADA];
// Mesmo formato de `GET /api/v1/opcoes` (`categorias`): na sessão integrada, as do banco tomam o lugar destas.
const CATEGORIAS_DEMO = { saida: CATEGORIAS_SAIDA, entrada: CATEGORIAS_ENTRADA };
const FONTES_RECURSO = ["Doações", "Edital ou convênio", "Recursos próprios", "Outra fonte"];
const FORMAS_PAGAMENTO = ["PIX", "Boleto", "Transferência", "Cartão de crédito", "Cartão de débito", "Dinheiro", "Cheque", "Outra"];
const STATUS_CADASTRO = { saida: ["Pago", "A pagar"], entrada: ["Recebido", "A receber"] };

export { CONTAS_FINANCEIRAS_INICIAIS, contasDoProjeto, LANCAMENTOS_INICIAIS, STATUS_GASTO, STATUS_ENTRADA, STATUS_LANCAMENTO, CATEGORIAS_SAIDA, CATEGORIAS_ENTRADA, CATEGORIAS_DEMO, RUBRICAS, FONTES_RECURSO, FORMAS_PAGAMENTO, STATUS_CADASTRO };
