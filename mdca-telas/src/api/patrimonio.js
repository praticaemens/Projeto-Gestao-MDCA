import { API_FINANCEIRO } from "./config.js";
import { baixarArquivo, requisitar } from "./cliente.js";

function urlPatrimonio(path, { referencia, projeto } = {}) {
  const params = new URLSearchParams();
  if (referencia) params.set("referencia", referencia);
  if (projeto !== undefined && projeto !== null && projeto !== "") params.set("projeto", String(projeto));
  const query = params.toString();
  return `${API_FINANCEIRO}/patrimonio/${path}${query ? `?${query}` : ""}`;
}

export const consultarPatrimonio = (filtros) => requisitar(urlPatrimonio("relatorio", filtros));

export const baixarRelatorioPatrimonio = (formato, filtros) => {
  if (!["pdf", "xlsx"].includes(formato)) throw new TypeError("Formato de patrimônio inválido.");
  const url = new URL(urlPatrimonio("exportacao", filtros), window.location.origin);
  url.searchParams.set("formato", formato);
  return baixarArquivo(url.toString());
};
