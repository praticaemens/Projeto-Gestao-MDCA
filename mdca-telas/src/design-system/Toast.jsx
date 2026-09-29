import { Icon } from "./Icon.jsx";

/**
 * Notificação (7.4). Canto inferior direito, 4 s, com ação
 * "Desfazer" quando aplicável. Erro permanece até ser fechado
 * (isso é decisão do chamador — o Toast por si só é passivo).
 */
export function Toast({ toast, onUndo }) {
  if (!toast) return null;
  return (
    <div
      role="status"
      aria-live="polite"
      className="ds-toast"
    >
      <Icon name="check-circle" size={16} weight="fill" />
      <span className="ds-compact">{toast.message}</span>
      {toast.undo && (
        <button type="button" className="ds-toast__undo" onClick={onUndo}>
          <Icon name="undo" size={14} /> Desfazer
        </button>
      )}
    </div>
  );
}
