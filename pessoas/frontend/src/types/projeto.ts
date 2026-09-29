/** Espelha `pessoas.projeto` / `pessoas.ciclo` (spec 002). */

export const TIPOS_DE_PROJETO = ["edital_externo", "projeto_da_casa", "a_definir"] as const;
export type TipoDeProjeto = (typeof TIPOS_DE_PROJETO)[number];

export const TIPO_NA_TELA: Record<TipoDeProjeto, string> = {
  edital_externo: "Edital externo",
  projeto_da_casa: "Projeto da casa",
  a_definir: "A definir",
};

export const STATUS_DE_CICLO_CODIGOS = ["planejado", "em_execucao", "encerrado"] as const;
export type StatusDeCiclo = (typeof STATUS_DE_CICLO_CODIGOS)[number];

export interface Projeto {
  id: number;
  nome: string;
  tipo: TipoDeProjeto;
  eixoAtuacaoId: number;
  descricao: string | null;
  /** RN01/RN03: projeto não é excluído — fica inativo e continua referenciável. */
  ativo: boolean;
  criadoEm: string;
}

export interface Ciclo {
  id: number;
  projetoId: number;
  ano: number;
  dataInicio: string;
  dataFim: string;
  vagas: number;
  status: StatusDeCiclo;
  /** RN04: a continuidade entre edições é esta referência, nunca o ano. */
  renovacaoDeCicloId: number | null;
}

export interface EixoAtuacao {
  id: number;
  codigo: string;
  nome: string;
}
