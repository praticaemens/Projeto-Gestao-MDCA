import { useEffect } from "react";
import { usePreferencia } from "./usePreferencia";

export type Tema = "system" | "light" | "dark";
export type Densidade = "padrao" | "compacta";

/** Tema claro/escuro. "system" deixa o `prefers-color-scheme` decidir. */
export function useTema() {
  const [tema, setTema] = usePreferencia<Tema>("mdca:theme", "system");
  useEffect(() => {
    const raiz = document.documentElement;
    if (tema === "system") raiz.removeAttribute("data-theme");
    else raiz.setAttribute("data-theme", tema);
  }, [tema]);
  return [tema, setTema] as const;
}

/** Densidade das tabelas e listas. */
export function useDensidade() {
  const [densidade, setDensidade] = usePreferencia<Densidade>("mdca:density", "padrao");
  useEffect(() => {
    const raiz = document.documentElement;
    if (densidade === "padrao") raiz.removeAttribute("data-density");
    else raiz.setAttribute("data-density", densidade);
  }, [densidade]);
  return [densidade, setDensidade] as const;
}
