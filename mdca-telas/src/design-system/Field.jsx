import { useId } from "react";
import { Icon } from "./Icon.jsx";

/**
 * Field — rótulo + campo + ajuda ou erro.
 * Regra 7.2:
 *   - Rótulo sempre visível acima do campo.
 *   - Campo obrigatório é a regra; marcar explicitamente apenas
 *     os opcionais com "(opcional)".
 *   - Mensagem de erro diz o que fazer.
 */
export function Field({ label, optional, error, help, children, id: propId }) {
  const gen = useId();
  const id = propId || gen;
  const errId = `${id}-err`;
  const helpId = `${id}-help`;
  const describedBy = [error && errId, help && helpId].filter(Boolean).join(" ") || undefined;

  // Injeta id e aria-describedby no input filho, sem exigir que
  // quem usa lembre disso caso a caso.
  const child =
    typeof children === "function"
      ? children({ id, "aria-describedby": describedBy, "aria-invalid": !!error || undefined })
      : children;

  return (
    <div className="ds-field">
      <label htmlFor={id} className="ds-field__label">
        {label}
        {optional && <span className="ds-field__optional"> (opcional)</span>}
      </label>
      {child}
      {help && !error && <span id={helpId} className="ds-field__help">{help}</span>}
      {error && (
        <span id={errId} className="ds-field__error" role="alert">
          <Icon name="alert-circle" size={13} weight="fill" /> {error}
        </span>
      )}
    </div>
  );
}

/** Input padrão. Passa por `Field` para ganhar rótulo + erro. */
export function Input({ error, mono, className = "", ...rest }) {
  return (
    <input
      className={`ds-input ${mono ? "ds-input--mono" : ""} ${error ? "ds-input--error" : ""} ${className}`.trim()}
      {...rest}
    />
  );
}

export function Select({ error, className = "", children, ...rest }) {
  return (
    <select className={`ds-select ${error ? "ds-select--error" : ""} ${className}`.trim()} {...rest}>
      {children}
    </select>
  );
}

/** Busca — input com ícone de lupa dentro. */
export function SearchInput({ value, onChange, placeholder = "Buscar" }) {
  return (
    <div className="ds-search">
      <span className="ds-search__icon">
        <Icon name="search" size={16} />
      </span>
      <Input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={placeholder}
      />
    </div>
  );
}
