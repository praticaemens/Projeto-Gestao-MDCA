import { useTrapFocus } from "../lib/hooks.js";
import { IconButton } from "./Button.jsx";

/**
 * Painel lateral (7.4).
 * 480 px, entra pela direita, animação var(--motion-panel).
 * Foco preso; Esc fecha.
 */
export function SidePanel({ title, onClose, children, footer }) {
  const trap = useTrapFocus(true, onClose);
  return (
    <div
      ref={trap}
      role="dialog"
      aria-modal="true"
      aria-labelledby="ds-panel-title"
      className="ds-panel"
    >
      <div className="ds-panel__head">
        <h2 id="ds-panel-title" className="ds-t2">{title}</h2>
        <IconButton icon="x" label="Fechar painel" onClick={onClose} />
      </div>
      <div className="ds-panel__body">{children}</div>
      {footer && <div className="ds-panel__foot">{footer}</div>}
    </div>
  );
}
