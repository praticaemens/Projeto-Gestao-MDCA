/**
 * Tipos do módulo financeiro, espelhando os schemas Pydantic de
 * `mdca-financeiro.onrender.com/openapi.json` (lidos do schema, não inferidos
 * do protótipo JavaScript).
 *
 * O financeiro é outro módulo, de outro time, com banco e backend próprios.
 * O que o une a este app é só a autenticação: o token vem do backend de
 * pessoas e o backend do financeiro o revalida a cada requisição, reconferindo
 * `ativo` e papéis. É isso que mantém a revogação de acesso imediata nos dois
 * lados — ver CONTRATO-PROJETO-CICLO.md.
 */

export type TipoLancamento = "entrada" | "saida";

export type StatusLancamento =
  | "Pago"
  | "A pagar"
  | "Aguardando NF"
  | "Vencido"
  | "Recebido"
  | "A receber";

export type FonteRecurso =
  | "Doações"
  | "Edital ou convênio"
  | "Recursos próprios"
  | "Outra fonte";

export type FormaPagamento =
  | "PIX"
  | "Boleto"
  | "Transferência"
  | "Cartão de crédito"
  | "Cartão de débito"
  | "Dinheiro"
  | "Cheque"
  | "Outra";

/** Papéis do módulo financeiro, em `financeiro.acesso_usuario`. */
export type PapelFinanceiro = "tesouraria" | "diretoria" | "admin";

export interface PermissoesFinanceiro {
  ver: boolean;
  lancar: boolean;
  prestacaoContas: boolean;
  administrar: boolean;
}

/**
 * Quem o backend do financeiro diz que você é. Note que `permissoes` vem do
 * servidor: o frontend nunca decide o que alguém pode fazer, só esconde o que
 * o servidor já disse que não pode. Quem autoriza é o backend, a cada chamada.
 */
export interface UsuarioFinanceiro {
  id: number;
  nome: string;
  email: string;
  papeis: string[];
  papelFinanceiro: PapelFinanceiro | null;
  permissoes: PermissoesFinanceiro;
}

export interface Comprovante {
  nome: string;
  tipo: string;
  tamanho: number;
  enviadoEm: string;
  url: string;
}

export interface Lancamento {
  id: number;
  tipo: TipoLancamento;
  valor: number;
  data: string;
  dataISO: string;
  vencimentoISO: string | null;
  descricao: string;
  rubrica: string;
  categoriaId: number;
  status: StatusLancamento;
  projetoId: number | null;
  contaFinanceiraId: number;
  conta: string;
  fonteRecurso: FonteRecurso;
  formaPagamento: FormaPagamento;
  contato: string;
  observacoes: string;
  comprovante: Comprovante | null;
  criadoEm: string;
  atualizadoEm: string;
}

export interface TotaisLancamentos {
  entradas: number;
  saidas: number;
  saldo: number;
}

export interface PaginaLancamentos {
  itens: Lancamento[];
  total: number;
  pagina: number;
  tamanho: number;
  totais: TotaisLancamentos;
}

/**
 * Projeto como o financeiro o enxerga. Os campos de identidade (id, nome,
 * tipo, ativo) vêm do schema `pessoas` por leitura cruzada — o financeiro tem
 * SELECT em `projeto` e `ciclo`, e nada além disso. Os valores agregados são
 * calculados do lado deles.
 */
export interface ProjetoFinanceiro {
  id: number;
  nome: string;
  tipo: string;
  ativo: boolean;
  lancamentos?: number;
  entradas?: number;
  saidas?: number;
  saldo?: number;
  saldoRealizado?: number;
}

export interface ContaFinanceira {
  id: number;
  projetoId: number | null;
  nome: string;
  ativa: boolean;
  saldo?: number;
}

export interface CategoriaFinanceira {
  id: number;
  nome: string;
  tipo: TipoLancamento;
  ativa: boolean;
}

export interface PorTipo {
  entrada: string[];
  saida: string[];
}

/**
 * Catálogo do domínio, servido por `GET /opcoes`. Existe para que status,
 * fontes, formas de pagamento e categorias venham do banco, e não de listas
 * fixas copiadas para dentro da tela — foi exatamente esse o defeito apontado
 * na revisão do PR #13.
 */
export interface OpcoesFinanceiro {
  statusPorTipo: PorTipo;
  statusCadastro: PorTipo;
  statusConcluidos: string[];
  statusPendentes: string[];
  fontesRecurso: string[];
  formasPagamento: string[];
  categorias: PorTipo;
}

export interface GastoPorCategoria {
  nome: string;
  valor: number;
  percentual: number;
}

export interface Vencimentos {
  total: number;
  aPagar: number;
  aReceber: number;
  itens: Lancamento[];
}

export interface ResumoDoPainel {
  inicio: string;
  fim: string;
  saldo: number;
  entradas: number;
  saidas: number;
  vencimentos: Vencimentos;
  gastosPorCategoria: GastoPorCategoria[];
  totalGastos: number;
}

export interface PontoDaSerie {
  periodo: string;
  entradas: number;
  saidas: number;
}

export interface SerieDoPainel {
  granularidade: string;
  ano: number;
  mes: number | null;
  pontos: PontoDaSerie[];
}

export interface LinhaDaPrestacao {
  rubrica: string;
  tipo: string;
  registros: number;
  total: number;
}

export interface PrestacaoDeContas {
  itens: LinhaDaPrestacao[];
  totalEntradas: number;
  totalSaidas: number;
  resultado: number;
}
