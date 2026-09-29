import { useEffect, useRef } from "react";

const FOCAVEIS =
  'input:not([disabled]), select:not([disabled]), textarea:not([disabled]), ' +
  'button:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** Prende o foco dentro do container (Tab e Shift+Tab circulam). */
export function useTrapFocus(ativo: boolean, aoEscapar?: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const container = ref.current;
    if (!ativo || !container) return;

    const naTecla = (e: KeyboardEvent) => {
      if (e.key === "Escape" && aoEscapar) {
        e.stopPropagation();
        aoEscapar();
        return;
      }
      if (e.key !== "Tab") return;
      const lista = Array.from(container.querySelectorAll<HTMLElement>(FOCAVEIS));
      const primeiro = lista[0];
      const ultimo = lista[lista.length - 1];
      if (!primeiro || !ultimo) return;
      if (e.shiftKey && document.activeElement === primeiro) {
        e.preventDefault();
        ultimo.focus();
      } else if (!e.shiftKey && document.activeElement === ultimo) {
        e.preventDefault();
        primeiro.focus();
      }
    };

    container.addEventListener("keydown", naTecla);
    return () => container.removeEventListener("keydown", naTecla);
  }, [ativo, aoEscapar]);
  return ref;
}
