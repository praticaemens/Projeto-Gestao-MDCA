/**
 * Interruptor. Sempre com rótulo próximo — cor sozinha nunca é o
 * único portador de informação (regra 12).
 */
export function Toggle({ checked, onChange, label }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked ? "true" : "false"}
      aria-label={label}
      className="ds-toggle"
      onClick={() => onChange(!checked)}
    />
  );
}
