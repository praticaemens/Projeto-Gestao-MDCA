/* =================================================================
   TOKENS — documento "Identidade visual e sistema de design" MDCA 1.0
==================================================================*/
/* Paletas — a interface usa variáveis CSS (var(--c-*)) para que o modo escuro
   troque todas as cores sem mexer nos estilos inline de cada tela. */
export const PALETA_CLARA = {
  g50: "#EAF5EC", g100: "#CDE8D3", g200: "#A3D5AE", g300: "#6FBC81",
  g400: "#45A65D", g500: "#2E7D32", g600: "#256B2A", g700: "#1C5220",
  g800: "#123816", g900: "#0A2210",
  sec: "#F3E4CA", secSoft: "#FAF3E6",
  n0: "#FFFFFF", n25: "#FAFAF9", n50: "#F4F5F4", n100: "#E8EAE9",
  n200: "#D5D8D6", n300: "#B4B9B6", n400: "#8A918D", n500: "#6A716D",
  n600: "#4F5551", n700: "#3A3F3C", n800: "#232725", n900: "#141715",
  danger: "#C0271B", dangerBg: "#FDF0EF", dangerBorder: "#F7DBD8",
  warning: "#B25E00", warningBg: "#FDF3D0", warningBorder: "#F0E0A8",
  info: "#1257A5", infoBg: "#E8F1FC", infoBorder: "#CFE1F5",
  success: "#256B2A", successBg: "#EAF5EC", successBorder: "#CDE8D3",
  rosa: "#A0285F", rosaBg: "#FDEBF3", violeta: "#5B3DB0", violetaBg: "#EFEBFB",
};

// Tema escuro: neutros invertidos, verdes claros viram texto/realce e superfícies ficam levemente esverdeadas.
export const PALETA_ESCURA = {
  g50: "#17301C", g100: "#1F4026", g200: "#2C5A35", g300: "#4C9A5F",
  g400: "#5DBB74", g500: "#3A9442", g600: "#2E7D32", g700: "#8FD19D",
  g800: "#BFE6C7", g900: "#0A2210",
  sec: "#1D211F", secSoft: "#131614",
  n0: "#1A1D1B", n25: "#171A18", n50: "#222624", n100: "#2C312E",
  n200: "#3C423E", n300: "#59615C", n400: "#7C847F", n500: "#98A09B",
  n600: "#B2B8B4", n700: "#C9CEC9", n800: "#E0E3E0", n900: "#F1F3F1",
  danger: "#F07167", dangerBg: "#3A1816", dangerBorder: "#5A2622",
  warning: "#E8A24C", warningBg: "#3A2C10", warningBorder: "#5A4418",
  info: "#6AAAEE", infoBg: "#14263F", infoBorder: "#1F3C63",
  success: "#6FBC81", successBg: "#17301C", successBorder: "#24472B",
  rosa: "#F08CB8", rosaBg: "#3A1A2A", violeta: "#B6A2F2", violetaBg: "#231C3D",
};

export const col = Object.fromEntries(Object.keys(PALETA_CLARA).map((k) => [k, `var(--c-${k})`]));

// Cores que NÃO mudam com o tema: barra superior, capas de projeto e texto sobre fundo verde.
export const fx = {
  g100: "#CDE8D3", g200: "#A3D5AE", g300: "#6FBC81", g400: "#45A65D", g500: "#2E7D32",
  g700: "#1C5220", g800: "#123816", g900: "#0A2210", branco: "#FFFFFF",
};

export const cssVars = (paleta) => Object.entries(paleta).map(([k, v]) => `--c-${k}: ${v};`).join(" ");

export const type = {
  display: { fontFamily: "'Instrument Sans'", fontSize: 36, lineHeight: "40px", letterSpacing: "-0.025em", fontWeight: 600 },
  t1: { fontFamily: "'Instrument Sans'", fontSize: 28, lineHeight: "34px", letterSpacing: "-0.02em", fontWeight: 600 },
  t2: { fontFamily: "'Instrument Sans'", fontSize: 22, lineHeight: "28px", letterSpacing: "-0.01em", fontWeight: 600 },
  t3: { fontFamily: "'IBM Plex Sans'", fontSize: 18, lineHeight: "24px", fontWeight: 600 },
  destaque: { fontFamily: "'IBM Plex Sans'", fontSize: 16, lineHeight: "22px", fontWeight: 500 },
  corpo: { fontFamily: "'IBM Plex Sans'", fontSize: 15, lineHeight: "22px", fontWeight: 400 },
  corpoCompacto: { fontFamily: "'IBM Plex Sans'", fontSize: 14, lineHeight: "20px", fontWeight: 400 },
  legenda: { fontFamily: "'IBM Plex Sans'", fontSize: 13, lineHeight: "18px", fontWeight: 400 },
  rotulo: { fontFamily: "'IBM Plex Sans'", fontSize: 11, lineHeight: "14px", letterSpacing: "0.06em", fontWeight: 600, textTransform: "uppercase" },
  numerico: { fontFamily: "'IBM Plex Mono'", fontSize: 14, lineHeight: "20px", fontWeight: 500, fontVariantNumeric: "tabular-nums" },
};

export const sp = { s1: 4, s2: 8, s3: 12, s4: 16, s5: 24, s6: 32, s7: 48, s8: 64 };
export const radius = { r1: 4, r2: 8, r3: 12, pill: 999 };
export const shadow = {
  s1: "0 1px 2px rgba(20,23,21,.06)",
  s2: "0 4px 12px rgba(20,23,21,.10)",
  s3: "0 16px 40px rgba(20,23,21,.16)",
};
