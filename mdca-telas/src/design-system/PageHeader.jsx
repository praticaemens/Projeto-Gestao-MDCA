/**
 * Cabeçalho de página. Título como substantivo (regra 13), com
 * subtítulo curto e slot pra ações no fim.
 */
export function PageHeader({ title, subtitle, children }) {
  return (
    <header className="ds-page__header">
      <div>
        <h1 className="ds-t1">{title}</h1>
        {subtitle && <p>{subtitle}</p>}
      </div>
      {children && <div style={{ display: "flex", gap: "var(--space-3)", flexWrap: "wrap" }}>{children}</div>}
    </header>
  );
}
