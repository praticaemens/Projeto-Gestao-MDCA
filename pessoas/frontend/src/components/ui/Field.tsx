import { useId, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes } from "react";
import { Icon } from "./Icon";

/**
 * Rótulo + campo + ajuda ou erro. Campo obrigatório é a regra; só o
 * opcional é marcado (regra 7.2). A mensagem de erro diz o que fazer.
 */
interface CamposInjetados {
  id: string;
  "aria-describedby": string | undefined;
  "aria-invalid": true | undefined;
}

export function Field({
  label,
  optional,
  error,
  help,
  children,
  id: idExterno,
}: {
  label: string;
  optional?: boolean;
  error?: string;
  help?: string;
  children: ReactNode | ((campos: CamposInjetados) => ReactNode);
  id?: string;
}) {
  const gerado = useId();
  const id = idExterno ?? gerado;
  const idErro = `${id}-err`;
  const idAjuda = `${id}-help`;
  const descrito = [error && idErro, help && idAjuda].filter(Boolean).join(" ") || undefined;

  const filho =
    typeof children === "function"
      ? children({ id, "aria-describedby": descrito, "aria-invalid": error ? true : undefined })
      : children;

  return (
    <div className="ds-field">
      <label htmlFor={id} className="ds-field__label">
        {label}
        {optional && <span className="ds-field__optional"> (opcional)</span>}
      </label>
      {filho}
      {help && !error && (
        <span id={idAjuda} className="ds-field__help">
          {help}
        </span>
      )}
      {error && (
        <span id={idErro} className="ds-field__error" role="alert">
          <Icon name="alert-circle" size={13} weight="fill" /> {error}
        </span>
      )}
    </div>
  );
}

export function Input({
  error,
  mono,
  className = "",
  ...resto
}: InputHTMLAttributes<HTMLInputElement> & { error?: boolean; mono?: boolean }) {
  const classes = ["ds-input", mono && "ds-input--mono", error && "ds-input--error", className]
    .filter(Boolean)
    .join(" ");
  return <input className={classes} {...resto} />;
}

export function Select({
  error,
  className = "",
  children,
  ...resto
}: SelectHTMLAttributes<HTMLSelectElement> & { error?: boolean }) {
  return (
    <select className={`ds-select ${error ? "ds-select--error" : ""} ${className}`.trim()} {...resto}>
      {children}
    </select>
  );
}

export function SearchInput({
  value,
  onChange,
  placeholder = "Buscar",
}: {
  value: string;
  onChange: (valor: string) => void;
  placeholder?: string;
}) {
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
