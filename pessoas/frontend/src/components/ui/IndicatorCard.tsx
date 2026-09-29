/** Rótulo em caixa alta, número em destaque. Sem depender de cor. */
export function IndicatorCard({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="ds-indicator">
      <span className="ds-indicator__label">{label}</span>
      <span className="ds-indicator__value">{value}</span>
    </div>
  );
}
