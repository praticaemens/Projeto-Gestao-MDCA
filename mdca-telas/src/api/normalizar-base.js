// Normaliza a URL base de uma API vinda de variável de build (`VITE_*`).
//
// Existe como módulo próprio, separado de `config.js`, porque `config.js` lê
// `import.meta.env` — que não existe no CommonJS do Jest, e por isso é trocado
// por um stub nos testes (ver `jest.config.cjs`). Aqui a função fica pura e
// testável de verdade.
//
// O que ela corrige, e por quê:
//
// 1. ESPAÇO EM VOLTA. Em 2026-11-10 o site publicado ficou com
//    `VITE_API_FINANCEIRO_URL` valendo " https://…" — um espaço à esquerda,
//    resquício de colar o valor no painel do Cloudflare. O navegador descarta
//    espaço em volta ao resolver uma URL, então o erro funcionou e passou
//    despercebido por semanas. Funcionar por tolerância do navegador não é
//    estar certo: o mesmo valor quebra em comparação de string, em allowlist
//    de CORS ou em log.
//
// 2. VALOR VAZIO. O código antigo usava `??`, que só substitui `undefined` e
//    `null`. Uma variável declarada em branco no painel vira "" e passa
//    direto, fazendo toda chamada virar relativa ao próprio site — 404 em
//    telas inteiras, com erro que não aponta para a configuração.
//
// 3. BARRA FINAL. Todas as chamadas montam `${BASE}/rota`, então um valor
//    terminado em "/" produz "…/api/v1//rota".
//
// Em qualquer um dos três casos o padrão de desenvolvimento é usado como rede,
// que é o comportamento que já existia quando a variável faltava por completo.
export function normalizarBaseDeApi(valor, padrao) {
  const limpo = String(valor ?? "").trim().replace(/\/+$/, "");
  return limpo === "" ? padrao : limpo;
}
