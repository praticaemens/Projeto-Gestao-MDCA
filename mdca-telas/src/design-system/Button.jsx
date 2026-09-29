import { Icon } from "./Icon.jsx";

/**
 * Botão — regra 7.1.
 * Variantes: primario, secundario, terciario, destrutivo.
 * Rótulo sempre em verbo no infinitivo (regra 7.1 e 13).
 */
export function Button({
  variant = "primario",
  icon,
  iconWeight,
  children,
  small,
  full,
  type = "button",
  disabled,
  onClick,
  ...rest
}) {
  const cls = {
    primario:    "ds-btn--primary",
    secundario:  "ds-btn--secondary",
    terciario:   "ds-btn--tertiary",
    destrutivo:  "ds-btn--destructive",
  }[variant] || "ds-btn--secondary";

  return (
    <button
      type={type}
      disabled={disabled}
      onClick={onClick}
      className={`ds-btn ${cls} ${small ? "ds-btn--small" : ""} ${full ? "ds-btn--full" : ""}`.trim()}
      {...rest}
    >
      {icon && <Icon name={icon} size={small ? 14 : 16} weight={iconWeight || "regular"} />}
      {children}
    </button>
  );
}

/**
 * Botão só de ícone. `label` é obrigatório para leitor de tela
 * (regra 6 · ícone sozinho sempre com aria-label).
 */
export function IconButton({ icon, iconWeight = "regular", label, size = 20, className = "", active, ...rest }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={`ds-icon-btn ${active ? "ds-icon-btn--active" : ""} ${className}`.trim()}
      {...rest}
    >
      <Icon name={icon} size={size} weight={iconWeight} />
    </button>
  );
}

/** Link em botão — para "Voltar", "Limpar filtros", etc. */
export function LinkButton({ children, ...rest }) {
  return (
    <button type="button" className="ds-link-btn" {...rest}>
      {children}
    </button>
  );
}
