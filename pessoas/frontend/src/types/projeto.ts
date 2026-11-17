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
  /** Quem tem o papel `coordenador` na equipe do projeto (spec 016). */
  coordenadorId?: number | null;
  coordenador?: string | null;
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

/** Corpo do `POST /projetos` (spec 016, tela "Novo projeto"). */
export interface NovoProjeto {
  nome: string;
  tipo: TipoDeProjeto;
  eixoAtuacaoId: number;
  descricao?: string | null;
  coordenadorId?: number | null;
}

/** Corpo do `PATCH /projetos/{id}`: só muda o que vier. Desativar é `ativo: false` (RN01/RN03). */
export interface EdicaoDeProjeto {
  ativo?: boolean;
  nome?: string;
  tipo?: TipoDeProjeto;
  eixoAtuacaoId?: number;
  descricao?: string | null;
  coordenadorId?: number | null;
}

export const PAPEIS_NO_PROJETO = ["coordenador", "educador", "membro", "fiscal", "leitura"] as const;
export type PapelNoProjeto = (typeof PAPEIS_NO_PROJETO)[number];

export const PAPEL_NO_PROJETO_NA_TELA: Record<PapelNoProjeto, string> = {
  coordenador: "Coordenação",
  educador: "Educação",
  membro: "Membro",
  fiscal: "Fiscal",
  leitura: "Leitura",
};

/** Espelha `MembroSaida` (spec 016): uma pessoa na equipe de um projeto. */
export interface Membro {
  projetoId: number;
  usuarioId: number;
  nome: string;
  email: string;
  papeis: string[];
  /** Código em `PAPEIS_NO_PROJETO`; string solta para não quebrar se o backend ganhar papel novo. */
  papelNoProjeto: string;
  nascimento: string | null;
}

export interface NovoMembro {
  usuarioId: number;
  papel?: PapelNoProjeto;
}
