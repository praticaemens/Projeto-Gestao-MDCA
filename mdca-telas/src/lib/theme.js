import { useEffect } from "react";
import { usePersisted } from "./hooks.js";

/**
 * Tema — regra 3.4: prefers-color-scheme com sobrescrita manual
 * persistida por usuário.
 *
 * Valores: "system" | "light" | "dark".
 * Aplicado via data-theme no <html>. "system" remove o atributo,
 * deixando o media query cuidar.
 */
export function useTheme() {
  const [theme, setTheme] = usePersisted("mdca:theme", "system");

  useEffect(() => {
    const el = document.documentElement;
    if (theme === "system") el.removeAttribute("data-theme");
    else el.setAttribute("data-theme", theme);
  }, [theme]);

  return [theme, setTheme];
}

/**
 * Densidade — regra 5.1: interruptor global por usuário.
 * Valores: "padrao" | "compacta".
 */
export function useDensity() {
  const [density, setDensity] = usePersisted("mdca:density", "padrao");

  useEffect(() => {
    const el = document.documentElement;
    if (density === "padrao") el.removeAttribute("data-density");
    else el.setAttribute("data-density", density);
  }, [density]);

  return [density, setDensity];
}
