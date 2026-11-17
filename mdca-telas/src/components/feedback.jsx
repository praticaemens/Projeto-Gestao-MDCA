import { Filter, Plus, Lock, AlertCircle, CheckCircle2, Undo2 } from "lucide-react";
import { col, type, sp, radius, shadow } from "../design/tokens.js";
import { Button } from "./ui.jsx";

function EmptyState({ title, action, onAction, tone = "primeiro" }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", gap: sp.s4, padding: `${sp.s7}px ${sp.s5}px`, maxWidth: 440 }}>
      <p style={{ ...type.corpo, color: col.n600, margin: 0 }}>{title}</p>
      {action && (
        <Button variant={tone === "filtro" ? "secundario" : "primario"} icon={tone === "filtro" ? Filter : Plus} onClick={onAction}>{action}</Button>
      )}
    </div>
  );
}

function RestrictedState({ texto, onRequestAccess, requested }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", gap: sp.s4, padding: `${sp.s7}px ${sp.s5}px`, maxWidth: 480 }}>
      <div style={{ width: 40, height: 40, borderRadius: radius.r2, background: col.secSoft, display: "flex", alignItems: "center", justifyContent: "center" }}>
        <Lock size={18} color={col.n500} />
      </div>
      <p style={{ ...type.corpo, color: col.n600, margin: 0 }}>{texto}</p>
      {onRequestAccess && (
        <Button variant="secundario" onClick={onRequestAccess} disabled={requested}>
          {requested ? "Solicitação enviada" : "Solicitar acesso"}
        </Button>
      )}
    </div>
  );
}

function ErrorBanner({ message, onRetry }) {
  return (
    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: sp.s3, background: col.dangerBg, border: `1px solid ${col.dangerBorder}`, borderRadius: radius.r2, padding: `${sp.s3}px ${sp.s4}px` }}>
      <div style={{ display: "flex", alignItems: "center", gap: sp.s2 }}>
        <AlertCircle size={16} color={col.danger} />
        <span style={{ ...type.corpoCompacto, color: col.n900 }}>{message}</span>
      </div>
      <button type="button" className="mdca-focus" onClick={onRetry} style={{ ...type.destaque, color: col.danger, background: "none", border: "none", cursor: "pointer" }}>Tentar novamente</button>
    </div>
  );
}

function Toast({ toast, onUndo }) {
  if (!toast) return null;
  return (
    <div className="mdca-toast-in" style={{ position: "fixed", right: 24, bottom: 24, background: col.n900, color: col.n0, borderRadius: radius.r2, padding: `${sp.s3}px ${sp.s4}px`, display: "flex", alignItems: "center", gap: sp.s4, boxShadow: shadow.s3, zIndex: 95 }}>
      <CheckCircle2 size={16} color={col.g300} />
      <span style={{ ...type.corpoCompacto }}>{toast.message}</span>
      {toast.undo && (
        <button className="mdca-focus" onClick={onUndo} style={{ background: "none", border: "none", color: col.g300, cursor: "pointer", display: "flex", alignItems: "center", gap: 4, ...type.destaque }}>
          <Undo2 size={14} /> Desfazer
        </button>
      )}
    </div>
  );
}

export { EmptyState, RestrictedState, ErrorBanner, Toast };
