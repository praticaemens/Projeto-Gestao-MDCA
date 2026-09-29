import type { ReactNode } from "react";
import { useTrapFocus } from "@/hooks/useTrapFocus";
import { Button, IconButton, type VarianteDeBotao } from "./Button";

/**
 * Só para decisão curta ou confirmação. Formulário longo vai para página
 * própria (regra 7.4). Foco preso enquanto aberto.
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
}: {
  title: string;
  message?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: VarianteDeBotao;
  onCancel: () => void;
  onConfirm: () => void;
  confirmDisabled?: boolean;
  children?: ReactNode;
  width?: number;
}) {
  const trap = useTrapFocus(true, onCancel);

  return (
    <div className="ds-modal__scrim" onMouseDown={onCancel}>
      <div
        ref={trap}
        role="dialog"
        aria-modal="true"
        aria-labelledby="ds-modal-title"
        className="ds-modal"
        style={{ width }}
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="ds-modal__head">
          <h2 id="ds-modal-title" className="ds-t2">
            {title}
          </h2>
          <IconButton icon="x" label="Fechar" onClick={onCancel} />
        </div>
        {message && <p className="ds-body ds-text-secondary">{message}</p>}
        {children}
        <div className="ds-modal__actions">
          <Button variant="secundario" onClick={onCancel}>
            {cancelLabel}
          </Button>
          <Button variant={variant} onClick={onConfirm} disabled={confirmDisabled}>
            {confirmLabel}
          </Button>
        </div>
      </div>
    </div>
  );
}
