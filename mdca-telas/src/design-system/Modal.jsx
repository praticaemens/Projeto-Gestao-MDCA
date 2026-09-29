import { useTrapFocus } from "../lib/hooks.js";
import { Button } from "./Button.jsx";
import { IconButton } from "./Button.jsx";

/**
 * Modal (7.4). Até 560px, raio 16, fundo escurecido 40%.
 * Só para decisão curta ou confirmação destrutiva; formulário
 * longo vai para página própria.
 *
 * Foco preso e devolvido ao gatilho ao fechar (regra 12 · teclado).
 */
export function Modal({
  title,
  message,
  confirmLabel = "Confirmar",
  cancelLabel = "Cancelar",
  variant = "destrutivo",
  onCancel,
  onConfirm,
  confirmDisabled,
  children,
  width = 460,
  size,
}) {
  const trap = useTrapFocus(true, onCancel);
  const finalWidth = size === "large" ? 560 : width;

  return (
    <div className="ds-modal__scrim" onMouseDown={onCancel}>
      <div
        ref={trap}
        role="dialog"
        aria-modal="true"
        aria-labelledby="ds-modal-title"
        className="ds-modal"
        style={{ width: finalWidth }}
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="ds-modal__head">
          <h2 id="ds-modal-title" className="ds-t2">{title}</h2>
          <IconButton icon="x" label="Fechar" onClick={onCancel} />
        </div>
        {message && <p className="ds-body ds-text-secondary" style={{ margin: 0 }}>{message}</p>}
        {children}
        <div className="ds-modal__actions">
          <Button variant="secundario" onClick={onCancel}>{cancelLabel}</Button>
          <Button
            variant={variant}
            icon={variant === "destrutivo" ? "trash" : undefined}
            onClick={onConfirm}
            disabled={confirmDisabled}
          >
            {confirmLabel}
          </Button>
        </div>
      </div>
    </div>
  );
}
