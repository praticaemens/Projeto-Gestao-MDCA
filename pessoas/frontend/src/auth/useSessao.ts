import { useContext } from "react";
import { ContextoDeSessao } from "@/auth/SessaoContext";

export function useSessao() {
  const sessao = useContext(ContextoDeSessao);
  if (!sessao) throw new Error("useSessao() precisa estar dentro de <ProvedorDeSessao>.");
  return sessao;
}
