/* Normalização da URL base das APIs. O caso que motivou isto é real: em
   2026-11-10 o site publicado em projeto-gestao-mdca.pages.dev tinha
   VITE_API_FINANCEIRO_URL com um espaço à esquerda e VITE_API_PESSOAS_URL
   ausente — o bundle no ar foi reproduzido byte a byte com essa combinação. */
import { normalizarBaseDeApi } from "../src/api/normalizar-base.js";

const PADRAO = "http://localhost:8000/api/v1";
const REAL = "https://projeto-gestao-mdca.onrender.com/api/v1";

// -------------------------------------------------------------- espaço em volta
test("espaço à esquerda é removido (o caso que foi ao ar em 2026-11-10)", () => {
  expect(normalizarBaseDeApi(" https://mdca-financeiro.onrender.com/api/v1", PADRAO))
    .toBe("https://mdca-financeiro.onrender.com/api/v1");
});

test("espaço à direita e quebra de linha também", () => {
  expect(normalizarBaseDeApi(`${REAL} `, PADRAO)).toBe(REAL);
  expect(normalizarBaseDeApi(`\n${REAL}\n`, PADRAO)).toBe(REAL);
});

// -------------------------------------------------------------------- vazio
test("variável em branco cai no padrão, em vez de virar URL relativa", () => {
  // `??` não protegia contra isto: "" passava direto e as chamadas viravam
  // relativas ao próprio site, dando 404 sem apontar para a configuração.
  expect(normalizarBaseDeApi("", PADRAO)).toBe(PADRAO);
  expect(normalizarBaseDeApi("   ", PADRAO)).toBe(PADRAO);
});

test("variável ausente continua caindo no padrão", () => {
  expect(normalizarBaseDeApi(undefined, PADRAO)).toBe(PADRAO);
  expect(normalizarBaseDeApi(null, PADRAO)).toBe(PADRAO);
});

// --------------------------------------------------------------- barra final
test("barra no fim é removida, para não gerar // na rota", () => {
  expect(normalizarBaseDeApi(`${REAL}/`, PADRAO)).toBe(REAL);
  expect(normalizarBaseDeApi(`${REAL}///`, PADRAO)).toBe(REAL);
  expect(normalizarBaseDeApi(` ${REAL}/ `, PADRAO)).toBe(REAL);
});

// ------------------------------------------------------------- valor correto
test("valor já correto passa intacto", () => {
  expect(normalizarBaseDeApi(REAL, PADRAO)).toBe(REAL);
});

test("só barras não é URL: cai no padrão", () => {
  expect(normalizarBaseDeApi("/", PADRAO)).toBe(PADRAO);
});
