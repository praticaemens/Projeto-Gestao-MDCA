/**
 * Espelha `RegistroDeAuditoria` (backend/app/schemas/auditoria.py), spec 001
 * US-03.
 *
 * `detalhes` tem dois formatos: numa criação, os valores gravados
 * (`{nome: "..."}`); numa alteração, `{campo: {antes, depois}}`. Para
 * entidade confidencial (conteúdo psicossocial) vem SEMPRE `null` — RN08.
 */
export interface RegistroDeAuditoria {
  id: number;
  /** `null` = ação de sistema, sem pessoa (ex.: criação do primeiro admin). */
  usuarioId: number | null;
  usuarioNome: string | null;
  acao: string;
  entidade: string;
  entidadeId: number;
  ocorridoEm: string;
  detalhes: Record<string, unknown> | null;
}

export interface FiltroDeAuditoria {
  pagina?: number;
  tamanho?: number;
  entidade?: string;
}
