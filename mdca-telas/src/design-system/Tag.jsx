import { STATUS_META, PERFIS } from "../data/seed.js";

/**
 * Tag de status (7.4).
 * Cinco status por domínio no máximo — o mapa STATUS_META já
 * enforça isso porque a busca cai para "neutral" se o rótulo
 * não estiver mapeado.
 */
export function Tag({ label, tone, children }) {
  const t = tone || STATUS_META[label] || "neutral";
  return <span className={`ds-tag ds-tag--${t}`}>{children || label}</span>;
}

/** Tag de perfil de acesso, cor semântica por portal. */
export function PerfilTag({ perfil }) {
  const label = PERFIS[perfil]?.label || perfil;
  const tone = PERFIS[perfil]?.tone || "neutral";
  return <Tag tone={tone} label={label} />;
}
