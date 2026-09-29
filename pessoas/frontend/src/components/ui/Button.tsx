import type { ButtonHTMLAttributes, ReactNode } from "react";
import { Icon, type NomeDeIcone, type PesoDeIcone } from "./Icon";

/** Botão. Rótulo sempre em verbo no infinitivo (regra 7.1 do design system). */
const VARIANTES = {
  primario: "ds-btn--primary",
  secundario: "ds-btn--secondary",
  terciario: "ds-btn--tertiary",
  destrutivo: "ds-btn--destructive",
} as const;

export type VarianteDeBotao = keyof typeof VARIANTES;

interface BotaoProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, "type"> {
  variant?: VarianteDeBotao;
  icon?: NomeDeIcone;
  iconWeight?: PesoDeIcone;
  children?: ReactNode;
  small?: boolean;
  full?: boolean;
  type?: "button" | "submit";
}

export function Button({
  variant = "primario",
  icon,
  iconWeight,
  children,
  small,
  full,
  type = "button",
  className = "",
  ...resto
}: BotaoProps) {
  const classes = ["ds-btn", VARIANTES[variant], small && "ds-btn--small", full && "ds-btn--full", className]
    .filter(Boolean)
    .join(" ");
  return (
    <button type={type} className={classes} {...resto}>
      {icon && <Icon name={icon} size={small ? 14 : 16} weight={iconWeight ?? "regular"} />}
      {children}
    </button>
  );
}

interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  icon: NomeDeIcone;
  iconWeight?: PesoDeIcone;
  /** Obrigatório: ícone sozinho sempre tem nome acessível. */
  label: string;
  size?: number;
  active?: boolean;
}

export function IconButton({
  icon,
  iconWeight = "regular",
  label,
  size = 20,
  className = "",
  active,
  ...resto
}: IconButtonProps) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={`ds-icon-btn ${active ? "ds-icon-btn--active" : ""} ${className}`.trim()}
      {...resto}
    >
      <Icon name={icon} size={size} weight={iconWeight} />
    </button>
  );
}

export function LinkButton({ children, ...resto }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button type="button" className="ds-link-btn" {...resto}>
      {children}
    </button>
  );
}
