/** Espelha `EventoSaida` (spec 016). "Excluir" na tela é cancelar; o evento fica no histórico. */
/** Hoje o backend só aceita o tipo "evento" (`TipoEvento` em app/models/dominio.py). */
export const TIPOS_DE_EVENTO = ["evento"] as const;

export interface Evento {
  id: number;
  /** AAAA-MM-DD. */
  data: string;
  titulo: string;
  projetoId: number;
  /** Código do tipo. */
  tipo: string;
}

export interface NovoEvento {
  data: string;
  titulo: string;
  projetoId: number;
}
