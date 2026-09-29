/**
 * Card — cartão de conteúdo. Nível 1 de elevação. Regra 5.
 */
export function Card({ children, pad, className = "" }) {
  return (
    <div className={`ds-card ${pad ? "ds-card--pad" : ""} ${className}`.trim()}>
      {children}
    </div>
  );
}
