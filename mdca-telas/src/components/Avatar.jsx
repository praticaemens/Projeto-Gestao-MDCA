import { col } from "../design/tokens.js";

const iniciais = (nome = "") => nome.trim().split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0].toUpperCase()).join("") || "?";

/** Foto redonda da pessoa/criança; sem foto, mostra as iniciais. */
export function Avatar({ nome, src, size = 32 }) {
  const base = { width: size, height: size, borderRadius: "50%", flexShrink: 0 };
  if (src) return <img src={src} alt={`Foto de ${nome}`} style={{ ...base, objectFit: "cover", display: "block" }} />;
  return (
    <span aria-hidden="true" style={{ ...base, display: "inline-flex", alignItems: "center", justifyContent: "center", background: col.g100, color: col.g700, fontSize: Math.round(size * 0.38), fontWeight: 600 }}>
      {iniciais(nome)}
    </span>
  );
}

/** Nome com a foto no canto, para as colunas de lista. */
export function NomeComFoto({ nome, foto, size = 32 }) {
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 10 }}>
      <Avatar nome={nome} src={foto} size={size} />
      <span>{nome}</span>
    </span>
  );
}
