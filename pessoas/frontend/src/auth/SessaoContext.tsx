import { createContext, useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { aoExpirarSessao, definirToken } from "@/api/cliente";
import type { Papel, RespostaLogin, UsuarioLogado } from "@/types/sessao";

/**
 * Único estado global do app. PADROES_TECNICOS.md §1: "Context só para
 * sessão/auth" — dado de servidor é TanStack Query, não Context.
 */

interface Sessao {
  usuario: UsuarioLogado | null;
  autenticado: boolean;
  entrar: (resposta: RespostaLogin) => void;
  sair: () => void;
  /**
   * Só para ESCONDER elemento de tela. Não é controle de acesso:
   * quem autoriza é o backend, a cada requisição (pessoas/CLAUDE.md).
   * Esconder o botão sem a rota protegida no backend não protege nada.
   */
  temPapel: (...papeis: Papel[]) => boolean;
}

export const ContextoDeSessao = createContext<Sessao | null>(null);

export function ProvedorDeSessao({ children }: { children: ReactNode }) {
  const [usuario, setUsuario] = useState<UsuarioLogado | null>(null);

  const sair = useCallback(() => {
    definirToken(null);
    setUsuario(null);
  }, []);

  const entrar = useCallback((resposta: RespostaLogin) => {
    definirToken(resposta.token);
    setUsuario(resposta.usuario);
  }, []);

  // Qualquer 401 vindo de qualquer tela derruba a sessão na hora.
  useEffect(() => {
    aoExpirarSessao(() => setUsuario(null));
  }, []);

  const valor = useMemo<Sessao>(
    () => ({
      usuario,
      autenticado: usuario !== null,
      entrar,
      sair,
      temPapel: (...papeis) => papeis.some((p) => usuario?.papeis.includes(p) ?? false),
    }),
    [usuario, entrar, sair],
  );

  return <ContextoDeSessao value={valor}>{children}</ContextoDeSessao>;
}
