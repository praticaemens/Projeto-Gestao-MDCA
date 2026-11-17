import type { ReactNode } from "react";

/**
 * Etiqueta de status. A cor reforça, nunca carrega sozinha a informação
 * (regra 7.4 do design system): o texto sempre está lá.
 */
export type TomDeTag =
  | "neutral"
  | "accent"
  | "success"
  | "info"
  | "warning"
  | "danger"
  | "administrativo"
  | "psicologia";

export function Tag({
  label,
  tone = "neutral",
  children,
}: {
  label?: string;
  tone?: TomDeTag;
  children?: ReactNode;
}) {
  return <span className={`ds-tag ds-tag--${tone}`}>{children ?? label}</span>;
}
