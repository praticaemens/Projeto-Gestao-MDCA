// Guarda dados só neste navegador (localStorage). Serve enquanto o backend não tem armazenamento
// de arquivo nem rota de chamada. Nunca lança: o navegador pode bloquear ou estar sem espaço.
export function lerLocal(chave, padrao) {
  try {
    const bruto = localStorage.getItem(chave);
    return bruto == null ? padrao : JSON.parse(bruto);
  } catch { return padrao; }
}

/** Devolve `false` quando não coube (cota cheia) ou o armazenamento está bloqueado. */
export function gravarLocal(chave, valor) {
  try {
    localStorage.setItem(chave, JSON.stringify(valor));
    return true;
  } catch { return false; }
}
