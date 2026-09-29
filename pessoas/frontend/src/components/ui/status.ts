import type { TomDeTag } from "./Tag";
import type { Papel } from "@/types/sessao";
import type { StatusDeCiclo } from "@/types/projeto";

/**
 * Rótulo e cor de cada estado do domínio. Substitui o `STATUS_META` do
 * protótipo, que era do domínio financeiro (Pago, Aguardando NF...).
 *
 * O backend manda o código (`em_execucao`); a tradução para português de
 * tela mora aqui, num lugar só — não espalhada em `if` pelas telas.
 */
export const STATUS_DE_CICLO: Record<StatusDeCiclo, { label: string; tone: TomDeTag }> = {
  planejado: { label: "Planejado", tone: "info" },
  em_execucao: { label: "Em execução", tone: "accent" },
  encerrado: { label: "Encerrado", tone: "neutral" },
};

export const PAPEL_NA_TELA: Record<Papel, { label: string; tone: TomDeTag }> = {
  admin: { label: "Administrador", tone: "administrativo" },
  coordenacao: { label: "Coordenação", tone: "accent" },
  educador: { label: "Educador", tone: "info" },
  psicologo: { label: "Psicólogo", tone: "psicologia" },
};

export const ATIVO_NA_TELA = {
  true: { label: "Ativo", tone: "success" as TomDeTag },
  false: { label: "Inativo", tone: "neutral" as TomDeTag },
};
