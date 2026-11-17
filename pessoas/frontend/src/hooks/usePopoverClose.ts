import { useEffect, useRef } from "react";

/** Fecha o popover ao clicar fora ou apertar Escape. */
export function usePopoverClose(aberto: boolean, aoFechar: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!aberto) return;
    const noMouse = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) aoFechar();
    };
    const naTecla = (e: KeyboardEvent) => {
      if (e.key === "Escape") aoFechar();
    };
    document.addEventListener("mousedown", noMouse);
    document.addEventListener("keydown", naTecla);
    return () => {
      document.removeEventListener("mousedown", noMouse);
      document.removeEventListener("keydown", naTecla);
    };
  }, [aberto, aoFechar]);
  return ref;
}
