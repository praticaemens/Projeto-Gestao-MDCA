/** Interruptor. Sempre acompanhado de rótulo: cor sozinha nunca informa. */
export function Toggle({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (valor: boolean) => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      className="ds-toggle"
      onClick={() => onChange(!checked)}
    />
  );
}
