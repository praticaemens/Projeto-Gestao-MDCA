import { useEffect, useRef, useState, useCallback } from "react";

/**
 * Fecha popover ao clicar fora ou apertar Escape.
 * Foco volta pro elemento que abriu (regra 12 · teclado).
 */
export function usePopoverClose(open, onClose) {
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const onMouse = (e) => {
      if (ref.current && !ref.current.contains(e.target)) onClose();
    };
    const onKey = (e) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("mousedown", onMouse);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onMouse);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, onClose]);
  return ref;
}

/**
 * Foca o primeiro elemento focável do container ao montar. Usado em
 * modais e painéis laterais (foco preso — regra 12).
 */
export function useAutoFocus(active = true) {
  const ref = useRef(null);
  useEffect(() => {
    if (!active || !ref.current) return;
    const el = ref.current.querySelector(
      'input, select, textarea, button, [tabindex]:not([tabindex="-1"])'
    );
    el?.focus();
  }, [active]);
  return ref;
}

/**
 * Prende foco dentro do container enquanto ele estiver montado
 * (Tab e Shift+Tab circulam). Regra 12 · teclado.
 */
export function useTrapFocus(active, onEscape) {
  const ref = useRef(null);
  useEffect(() => {
    if (!active || !ref.current) return undefined;
    const container = ref.current;
    const focusables = () =>
      Array.from(
        container.querySelectorAll(
          'input:not([disabled]), select:not([disabled]), textarea:not([disabled]), button:not([disabled]), [tabindex]:not([tabindex="-1"])'
        )
      );

    const onKey = (e) => {
      if (e.key === "Escape" && onEscape) {
        e.stopPropagation();
        onEscape();
        return;
      }
      if (e.key !== "Tab") return;
      const list = focusables();
      if (list.length === 0) return;
      const first = list[0];
      const last = list[list.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };

    container.addEventListener("keydown", onKey);
    return () => container.removeEventListener("keydown", onKey);
  }, [active, onEscape]);
  return ref;
}

/**
 * Estado sincronizado com um parâmetro da URL (hash query string).
 * Regra 7.3: ordenação e filtros vão para a URL para que o link
 * possa ser compartilhado.
 */
export function useUrlParam(key, initial = "") {
  const read = () => {
    const raw = window.location.hash.split("?")[1] || "";
    const params = new URLSearchParams(raw);
    return params.get(key) ?? initial;
  };
  const [value, setValueState] = useState(read);

  useEffect(() => {
    const onHash = () => setValueState(read());
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const setValue = useCallback(
    (next) => {
      const [path, raw = ""] = window.location.hash.split("?");
      const params = new URLSearchParams(raw);
      if (next === "" || next == null) params.delete(key);
      else params.set(key, String(next));
      const q = params.toString();
      const nh = q ? `${path}?${q}` : path;
      window.history.replaceState(null, "", nh || "#");
      setValueState(next ?? "");
    },
    [key]
  );

  return [value, setValue];
}

/**
 * Estado persistido em localStorage. Cai de volta pro default se o
 * armazenamento estiver bloqueado ou vazio.
 */
export function usePersisted(key, initial) {
  const [value, setValue] = useState(() => {
    try {
      const raw = localStorage.getItem(key);
      return raw != null ? JSON.parse(raw) : initial;
    } catch {
      return initial;
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      /* ignora — sessão privada, quota, etc. */
    }
  }, [key, value]);
  return [value, setValue];
}

/**
 * Delay para simular loading nas telas do protótipo.
 */
export function useFakeLoading(ms = 600) {
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    const t = setTimeout(() => setLoading(false), ms);
    return () => clearTimeout(t);
  }, [ms]);
  return loading;
}
