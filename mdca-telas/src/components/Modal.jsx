import { useEffect } from "react";
import { X, Trash2 } from "lucide-react";
import { col, type, sp, radius, shadow } from "../design/tokens.js";
import { Button } from "./ui.jsx";

function Modal({ title, message, confirmLabel = "Confirmar", variant = "destrutivo", onCancel, onConfirm, confirmDisabled = false, children, width = 460, stickyActions = false, extraAction }) {
  useEffect(() => {
    const aoTeclar = (e) => { if (e.key === "Escape") onCancel(); };
    document.addEventListener("keydown", aoTeclar);
    return () => document.removeEventListener("keydown", aoTeclar);
  }, [onCancel]);
  return (
    <div style={{ position: "fixed", inset: 0, background: "rgba(20,23,21,0.4)", zIndex: 100, display: "flex", alignItems: "center", justifyContent: "center", padding: sp.s4 }} onClick={onCancel}>
      <div className="mdca-modal-in" role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()} style={{ background: col.sec, borderRadius: radius.r3, boxShadow: shadow.s3, width, maxWidth: "100%", maxHeight: "90vh", overflowY: "auto", padding: sp.s5, display: "flex", flexDirection: "column", gap: sp.s4 }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <h3 style={{ ...type.t2, color: col.n900, margin: 0 }}>{title}</h3>
          <button className="mdca-focus" aria-label="Fechar" onClick={onCancel} style={{ background: "none", border: "none", cursor: "pointer", padding: 4 }}><X size={18} color={col.n500} /></button>
        </div>
        {message && <p style={{ ...type.corpo, color: col.n600, margin: 0 }}>{message}</p>}
        {children}
        <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "flex-end", gap: sp.s3, marginTop: sp.s2, ...(stickyActions ? { position: "sticky", bottom: -sp.s5, background: col.sec, padding: "12px 0 0", zIndex: 1 } : {}) }}>
          <Button variant="secundario" onClick={onCancel}>Cancelar</Button>
          {extraAction && <Button variant="secundario" onClick={extraAction.onClick} disabled={extraAction.disabled}>{extraAction.label}</Button>}
          <Button variant={variant} icon={variant === "destrutivo" ? Trash2 : undefined} onClick={onConfirm} disabled={confirmDisabled}>{confirmLabel}</Button>
        </div>
      </div>
    </div>
  );
}

export { Modal };
