import { Icon } from "./Icon";
import { Button } from "./Button";

/**
 * `tone="primeiro"`: primeiro uso — explica e oferece a criação.
 * `tone="filtro"`: nada corresponde ao filtro — oferece limpar.
 */
export function EmptyState({
  title,
  action,
  onAction,
  tone = "primeiro",
}: {
  title: string;
  action?: string;
  onAction?: () => void;
  tone?: "primeiro" | "filtro";
}) {
  return (
    <div className="ds-empty">
      <p className="ds-body ds-text-secondary">{title}</p>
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

/** Sem permissão. Explica quem libera — não é um erro do usuário. */
export function RestrictedState({ texto }: { texto: string }) {
  return (
    <div className="ds-empty">
      <div className="ds-empty__icon">
        <Icon name="lock" size={18} />
      </div>
      <p className="ds-body ds-text-secondary">{texto}</p>
    </div>
  );
}

export function ErrorBanner({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="ds-error-banner" role="alert">
      <div className="ds-error-banner__msg">
        <Icon name="alert-circle" size={16} weight="fill" />
        <span>{message}</span>
      </div>
      {onRetry && (
        <button type="button" className="ds-link-btn ds-link-btn--danger" onClick={onRetry}>
          Tentar novamente
        </button>
      )}
    </div>
  );
}
