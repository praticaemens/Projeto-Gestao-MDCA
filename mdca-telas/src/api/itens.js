import { API_FINANCEIRO } from "./config.js";
import { baixarArquivo, requisitar } from "./cliente.js";

const LIMITE_COMPROVANTE = 10 * 1024 * 1024;
const TIPOS_COMPROVANTE = new Set(["application/pdf", "image/jpeg", "image/png"]);

export function comprovanteDeItemValido(arquivo) {
  if (!arquivo || arquivo.size <= 0 || arquivo.size > LIMITE_COMPROVANTE) return false;
  const extensao = arquivo.name?.split(".").at(-1)?.toLowerCase();
  return TIPOS_COMPROVANTE.has(arquivo.type) ||
    ((extensao === "pdf" && arquivo.type === "") ||
      (["jpg", "jpeg"].includes(extensao) && arquivo.type === "") ||
      (extensao === "png" && arquivo.type === ""));
}

export function listarItens({ pagina = 1, tamanho = 20, categoriaId, projeto, status, busca } = {}) {
  const params = new URLSearchParams({ pagina: String(pagina), tamanho: String(tamanho) });
  if (categoriaId) params.set("categoria_id", String(categoriaId));
  if (projeto !== undefined && projeto !== null && projeto !== "") params.set("projeto", String(projeto));
  if (status) params.set("status", status);
  if (busca?.trim()) params.set("busca", busca.trim());
  return requisitar(`${API_FINANCEIRO}/itens?${params}`);
}

export const obterItem = (id) => requisitar(`${API_FINANCEIRO}/itens/${id}`);
export const criarItem = (corpo) => requisitar(`${API_FINANCEIRO}/itens`, { metodo: "POST", corpo });
export const editarItem = (id, corpo) => requisitar(`${API_FINANCEIRO}/itens/${id}`, { metodo: "PATCH", corpo });
export const baixarItem = (id, corpo) => requisitar(`${API_FINANCEIRO}/itens/${id}/baixa`, { metodo: "POST", corpo });

export function enviarComprovanteItem(id, arquivo) {
  if (!comprovanteDeItemValido(arquivo)) throw new TypeError("Escolha PDF, JPG ou PNG de até 10 MB.");
  return requisitar(`${API_FINANCEIRO}/itens/${id}/comprovante`, { metodo: "PUT", arquivo });
}

export const removerComprovanteItem = (id) => requisitar(`${API_FINANCEIRO}/itens/${id}/comprovante`, { metodo: "DELETE" });
export const baixarArquivoComprovanteItem = (id) => baixarArquivo(`${API_FINANCEIRO}/itens/${id}/comprovante`);

export { LIMITE_COMPROVANTE };
