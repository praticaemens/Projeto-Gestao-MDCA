import { lerLocal } from "../../lib/armazenamentoLocal.js";

export const FOTOS_KEY = "mdca-fotos";

/** Chave de quem aparece numa foto: "crianca:12" ou "pessoa:3". */
export const chaveDe = (tipo, id) => `${tipo}:${id}`;

/** { perfis: { "crianca:12": dataUrl }, galeria: [{ id, projetoId, src, legenda, dataISO, pessoas: ["crianca:12"], autor }] } */
export function fotosIniciais() {
  const salvo = lerLocal(FOTOS_KEY, null);
  const perfis = salvo && typeof salvo.perfis === "object" && !Array.isArray(salvo.perfis) ? salvo.perfis : {};
  const galeria = salvo && Array.isArray(salvo.galeria) ? salvo.galeria : [];
  return { perfis, galeria };
}

export const fotosDaPessoa = (galeria, tipo, id) => galeria.filter((f) => (f.pessoas || []).includes(chaveDe(tipo, id)));
