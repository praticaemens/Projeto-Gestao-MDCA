import { API_FINANCEIRO } from "./config.js";
import { baixarArquivo, requisitar } from "./cliente.js";

export function parametrosDoacoes(filtros = {}) {
  const params = new URLSearchParams();
  const nomes = {
    projeto: "projeto", inicio: "inicio", fim: "fim", doador: "doador",
    valorMinimo: "valor_minimo", valorMaximo: "valor_maximo", pagamento: "pagamento",
  };
  for (const [chave, nome] of Object.entries(nomes)) {
    const valor = filtros[chave];
    if (valor !== undefined && valor !== null && String(valor).trim() !== "") params.set(nome, String(valor).trim());
  }
  return params;
}

export function listarDoacoes(filtros = {}, { pagina = 1, tamanho = 50 } = {}) {
  const params = parametrosDoacoes(filtros);
  params.set("pagina", String(pagina));
  params.set("tamanho", String(tamanho));
  return requisitar(`${API_FINANCEIRO}/doacoes?${params.toString()}`);
}

export function baixarCsvDoacoes(filtros = {}) {
  const params = parametrosDoacoes(filtros);
  return baixarArquivo(`${API_FINANCEIRO}/doacoes/exportar?${params.toString()}`);
}

export async function exportarDoacoes(filtros = {}) {
  const arquivo = await baixarCsvDoacoes(filtros);
  const url = URL.createObjectURL(arquivo);
  const link = document.createElement("a");
  link.href = url;
  link.download = "doacoes.csv";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
