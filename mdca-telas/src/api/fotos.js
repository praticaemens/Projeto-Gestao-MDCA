/* Fotos de perfil e capa (spec 017).

   Os bytes vem do backend com autenticacao — nunca de URL publica, porque
   foto de crianca e dado sensivel e a regra do modulo proibe bucket publico.

   `<img src>` nao carrega cabecalho `Authorization`, entao baixamos o blob e
   criamos um object URL. Quem cria TEM de revogar: `URL.revokeObjectURL` no
   logout e a cada troca, senao o navegador segura a imagem na memoria pelo
   resto da sessao. */
import { baixarArquivo, requisitar } from "./cliente.js";
import { API_PESSOAS } from "./config.js";

const url = (tipo, alvoId) => `${API_PESSOAS}/fotos/${tipo}/${alvoId}`;

/** Ids que TEM foto, ja recortados pelo escopo no servidor. Sem bytes:
    serve para a tela saber onde ha foto sem pedir imagem que nao existe. */
export const listarAlvos = (tipo) =>
  requisitar(`${API_PESSOAS}/fotos/${tipo}`).then((r) => r?.alvos ?? []);

/** Object URL da foto. Quem chama fica responsavel por revogar. */
export async function baixar(tipo, alvoId) {
  return URL.createObjectURL(await baixarArquivo(url(tipo, alvoId)));
}

export const enviar = (tipo, alvoId, arquivo) =>
  requisitar(url(tipo, alvoId), { metodo: "PUT", arquivo });

export const remover = (tipo, alvoId) => requisitar(url(tipo, alvoId), { metodo: "DELETE" });
