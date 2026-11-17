import type { Papel } from "./sessao";

/** Portais que se pode pedir — espelha `PORTAIS_SOLICITAVEIS` (models/dominio.py). */
export const PORTAIS_SOLICITAVEIS = ["financeiro", "administrativo"] as const;
export type Portal = (typeof PORTAIS_SOLICITAVEIS)[number];

export const PORTAL_NA_TELA: Record<Portal, string> = {
  financeiro: "Financeiro",
  administrativo: "Administrativo",
};

/** Papéis que abrem cada portal — espelha `PAPEIS_POR_PORTAL`. O backend confere de novo. */
export const PAPEIS_POR_PORTAL: Record<Portal, readonly Papel[]> = {
  financeiro: ["tesouraria", "diretoria"],
  administrativo: ["coordenacao", "educador"],
};

/** Papel concedido quando o admin não escolhe — espelha `PAPEL_PADRAO_DO_PORTAL`. */
export const PAPEL_PADRAO_DO_PORTAL: Record<Portal, Papel> = {
  financeiro: "diretoria",
  administrativo: "educador",
};

export type StatusDaSolicitacao = "Pendente" | "Aprovado" | "Recusado";

/** Espelha `SolicitacaoSaida` (schemas/telas.py). */
export interface Solicitacao {
  id: number;
  usuarioId: number;
  nome: string;
  email: string;
  acesso: string;
  justificativa: string | null;
  status: StatusDaSolicitacao;
  papelConcedido: string | null;
  criadoEm: string;
}

export interface NovaSolicitacao {
  acesso: Portal;
  justificativa?: string;
}
