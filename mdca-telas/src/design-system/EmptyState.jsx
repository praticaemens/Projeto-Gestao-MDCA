import { Icon } from "./Icon.jsx";
import { Button } from "./Button.jsx";

/**
 * Estados vazios — regra 9.
 *
 * `tone="primeiro"`: primeiro uso — explica e oferece a criação.
 * `tone="filtro"`: nada corresponde ao filtro — oferece limpar.
 */
export function EmptyState({ title, action, onAction, tone = "primeiro" }) {
  return (
    <div className="ds-empty">
      <p className="ds-body ds-text-secondary" style={{ margin: 0 }}>{title}</p>
      {action && (
        <Button
          variant={tone === "filtro" ? "secundario" : "primario"}
          icon={tone === "filtro" ? "filter" : "plus"}
          onClick={onAction}
        >
          {action}
        </Button>
      )}
    </div>
  );
}

/** Sem permissão — regra 9. Explica quem libera. */
export function RestrictedState({ texto, onRequestAccess, requested }) {
  return (
    <div className="ds-empty">
      <div className="ds-empty__icon">
        <Icon name="lock" size={18} />
      </div>
      <p className="ds-body ds-text-secondary" style={{ margin: 0 }}>{texto}</p>
      {onRequestAccess && (
        <Button variant="secundario" onClick={onRequestAccess} disabled={requested}>
          {requested ? "Solicitação enviada" : "Solicitar acesso"}
        </Button>
      )}
    </div>
  );
}

/** Estado de erro — regra 9. Preserva o que o usuário digitou. */
export function ErrorBanner({ message, onRetry }) {
  return (
    <div className="ds-error-banner" role="alert">
      <div className="ds-error-banner__msg">
        <Icon name="alert-circle" size={16} weight="fill" />
        <span>{message}</span>
      </div>
      {onRetry && (
        <button
          type="button"
          className="ds-link-btn"
          style={{ color: "var(--danger)" }}
          onClick={onRetry}
        >
          Tentar novamente
        </button>
      )}
    </div>
  );
}
