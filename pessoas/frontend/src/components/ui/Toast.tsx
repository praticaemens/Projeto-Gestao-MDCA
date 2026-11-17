import { Icon } from "./Icon";

export interface Aviso {
  mensagem: string;
  tom?: "sucesso" | "erro";
}

/** Canto inferior direito, some sozinho. Quem controla o tempo é o Layout. */
export function Toast({ aviso }: { aviso: Aviso | null }) {
  if (!aviso) return null;
  const erro = aviso.tom === "erro";
  return (
    <div role="status" aria-live="polite" className="ds-toast">
      <Icon name={erro ? "alert-circle" : "check-circle"} size={16} weight="fill" />
      <span className="ds-compact">{aviso.mensagem}</span>
    </div>
  );
}
