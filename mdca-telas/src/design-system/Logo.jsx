/**
 * Logo MDCA — regra 2 do documento.
 *
 * O letreiro multicolorido é o único elemento gráfico herdado e
 * não deve ser redesenhado. Como o SVG oficial ainda não foi
 * vetorizado (pendência registrada na própria seção 2), este
 * arquivo entrega um marcador honesto: o letreiro "MDCA" com as
 * quatro cores originais do logo (vermelho, amarelo, azul, verde)
 * no lugar certo, esperando ser substituído por
 * public/logo-mdca.svg assim que o arquivo oficial chegar.
 *
 * As três variantes (completa, letreiro, monograma) já ficam
 * prontas para receber o SVG.
 */

const LOGO_COLORS = {
  m: "var(--logo-red)",
  d: "var(--logo-yellow)",
  c: "var(--logo-blue)",
  a: "var(--logo-green)",
};

/** Letreiro colorido "MDCA" — usado no cabeçalho e no login. */
export function LogoLetreiro({ height = 24, title = "MDCA" }) {
  return (
    <svg
      role="img"
      aria-label={title}
      viewBox="0 0 120 24"
      height={height}
      width={height * 5}
      style={{ display: "block", flexShrink: 0 }}
    >
      <title>{title}</title>
      {/* M */}
      <text x="0"  y="20" fontFamily="Instrument Sans, system-ui, sans-serif" fontWeight="700" fontSize="22" fill={LOGO_COLORS.m}>M</text>
      {/* D */}
      <text x="30" y="20" fontFamily="Instrument Sans, system-ui, sans-serif" fontWeight="700" fontSize="22" fill={LOGO_COLORS.d}>D</text>
      {/* C */}
      <text x="60" y="20" fontFamily="Instrument Sans, system-ui, sans-serif" fontWeight="700" fontSize="22" fill={LOGO_COLORS.c}>C</text>
      {/* A */}
      <text x="88" y="20" fontFamily="Instrument Sans, system-ui, sans-serif" fontWeight="700" fontSize="22" fill={LOGO_COLORS.a}>A</text>
    </svg>
  );
}

/**
 * Monograma "M" — regra 2: barra lateral recolhida, favicon,
 * avatar do sistema. Mínimo 24 px.
 */
export function LogoMonograma({ size = 32 }) {
  return (
    <img
      src="/favicon.svg"
      alt="MDCA Logo"
      style={{
        width: size,
        height: size,
        borderRadius: "var(--radius-2)",
        objectFit: "contain",
        flexShrink: 0,
      }}
    />
  );
}

/**
 * Assinatura completa: monograma + letreiro + "Plataforma de gestão".
 * Usada na barra lateral expandida e nos e-mails/relatórios.
 */
export function Logo({ collapsed = false }) {
  if (collapsed) return <LogoMonograma size={32} />;
  return (
    <div style={{ display: "flex", alignItems: "center", gap: "var(--space-3)" }}>
      <LogoMonograma size={32} />
      <div
        style={{
          fontFamily: "var(--font-heading)",
          fontSize: "14px",
          fontWeight: 600,
          color: "var(--text-primary)",
          lineHeight: 1.2,
        }}
      >
        Plataforma de gestão
      </div>
    </div>
  );
}
