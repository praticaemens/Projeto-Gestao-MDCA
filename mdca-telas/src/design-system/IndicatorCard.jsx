import { Icon } from "./Icon.jsx";

/**
 * Cartão de indicador (7.4).
 * "Rótulo em 11 px caixa alta, número em Display, variação com
 * sinal E ícone. Nunca só a cor para indicar alta ou queda."
 */
export function IndicatorCard({ label, value, delta, positive }) {
  const arrow = positive ? "arrow-up-right" : "arrow-down-right";
  return (
    <div className="ds-indicator">
      <span className="ds-indicator__label">{label}</span>
      <span className="ds-indicator__value">{value}</span>
      {delta && (
        <span
          className={`ds-indicator__delta ${
            positive === true ? "ds-indicator__delta--pos" : positive === false ? "ds-indicator__delta--neg" : ""
          }`.trim()}
        >
          {positive != null && <Icon name={arrow} size={13} weight="bold" />}
          {delta}
        </span>
      )}
    </div>
  );
}
