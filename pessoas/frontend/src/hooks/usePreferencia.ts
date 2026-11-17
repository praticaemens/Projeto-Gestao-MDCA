import { useEffect, useState } from "react";

/**
 * Preferência visual do usuário (tema, densidade), guardada no navegador.
 *
 * Esta é a ÚNICA exceção autorizada à proibição de `localStorage` deste
 * projeto — ver `frontend/CLAUDE.md`, "Sessão e token". O que é gravado
 * aqui é "claro ou escuro" e "padrão ou compacta": nenhum dado pessoal,
 * nenhum identificador, nenhum token. A proibição existe porque um XSS
 * lê o armazenamento; ler a preferência de tema de alguém não é ganho
 * nenhum para um atacante, e perder o tema a cada F5 é ruim de verdade.
 *
 * Qualquer outro uso continua barrado pelo ESLint, de propósito.
 */
export function usePreferencia<T extends string>(chave: string, inicial: T) {
  const [valor, setValor] = useState<T>(() => {
    try {
      // eslint-disable-next-line no-restricted-globals
      return (localStorage.getItem(chave) as T | null) ?? inicial;
    } catch {
      return inicial; // sessão privada, armazenamento bloqueado, cota
    }
  });

  useEffect(() => {
    try {
      // eslint-disable-next-line no-restricted-globals
      localStorage.setItem(chave, valor);
    } catch {
      /* preferência é conveniência: falhar em silêncio é o certo aqui */
    }
  }, [chave, valor]);

  return [valor, setValor] as const;
}
