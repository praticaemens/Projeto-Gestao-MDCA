/** Espelha `AtendimentoSaida` (spec 016). Só metadado: o conteúdo do atendimento não passa por aqui (RN08). */
export const TIPOS_DE_ATENDIMENTO = ["Individual", "Familiar", "Grupo"] as const;
export type TipoDeAtendimento = (typeof TIPOS_DE_ATENDIMENTO)[number];

export const STATUS_DE_ATENDIMENTO = ["Agendado", "Concluído"] as const;
export type StatusDeAtendimento = (typeof STATUS_DE_ATENDIMENTO)[number];

export interface Atendimento {
  id: number;
  /** AAAA-MM-DD. */
  data: string;
  /** Minimização: primeiro nome e iniciais, não o nome completo. */
  crianca: string;
  psicologoId: number;
  psicologo: string;
  projetoId: number;
  tipo: TipoDeAtendimento;
  status: StatusDeAtendimento;
}

export interface NovoAtendimento {
  crianca: string;
  projetoId: number;
  tipo: TipoDeAtendimento;
  status: StatusDeAtendimento;
  /** Sem data, o backend usa hoje. */
  data?: string;
}
