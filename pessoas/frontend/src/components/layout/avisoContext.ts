import { createContext, useContext } from "react";
import type { Aviso } from "@/components/ui";

export const AvisoContext = createContext<((aviso: Aviso | null) => void) | null>(null);

/** Mostra a notificação de canto. Disponível em qualquer tela do Layout. */
export function useAviso() {
  const definir = useContext(AvisoContext);
  return (mensagem: string, tom: Aviso["tom"] = "sucesso") => definir?.({ mensagem, tom });
}
