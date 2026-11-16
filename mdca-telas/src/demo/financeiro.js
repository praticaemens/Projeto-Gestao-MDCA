/* Vocabulário fechado do portal financeiro — os mesmos textos do backend
   (`financeiro/backend/app/models/dominio.py`). Sem registro fictício: contas,
   lançamentos e categorias reais vêm da API. As categorias daqui só servem de
   lista inicial nos formulários testados isoladamente. */

const contasDoProjeto = (contas, projetoId) => contas.filter((conta) => conta.projetoId === (projetoId ? Number(projetoId) : null));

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

export { contasDoProjeto, STATUS_GASTO, STATUS_ENTRADA, STATUS_LANCAMENTO, CATEGORIAS_SAIDA, CATEGORIAS_ENTRADA, CATEGORIAS_DEMO, RUBRICAS, FONTES_RECURSO, FORMAS_PAGAMENTO, STATUS_CADASTRO };
