import { gravarLocal, lerLocal } from "../../lib/armazenamentoLocal.js";

export const FOTOS_KEY = "mdca-fotos";

/** Chave de quem aparece numa foto: "crianca:12" ou "pessoa:3". */
export const chaveDe = (tipo, id) => `${tipo}:${id}`;

/* As fotos de PERFIL e as CAPAS saem daqui: agora vivem no banco e chegam
   pela API autenticada (`src/api/fotos.js`). Ficavam no `localStorage`, o que
   tinha tres defeitos — sumiam ao trocar de maquina, batiam no limite de ~5 MB
   do navegador, e foto de CRIANCA sobrevivia ao logout, visivel para a
   proxima pessoa a usar o mesmo computador.

   A GALERIA do projeto continua aqui, com o mesmo problema, porque e outra
   estrutura (varias fotos por projeto, com legenda e pessoas marcadas) e
   precisa de tabela propria. Esta anotado, nao resolvido. */

/** { galeria: [{ id, projetoId, src, legenda, dataISO, pessoas: ["crianca:12"], autor }] } */
export function fotosIniciais() {
  const salvo = lerLocal(FOTOS_KEY, null);
  return { galeria: salvo && Array.isArray(salvo.galeria) ? salvo.galeria : [] };
}

/** Apaga os perfis que ficaram no navegador de antes da migracao para o banco.
    Roda uma vez, no primeiro carregamento depois da mudanca: sem isso as fotos
    antigas continuariam no `localStorage` para sempre, sem ninguem usa-las —
    o vazamento continuaria de pe sem nem aparecer na tela. */
export function esquecerPerfisLocais() {
  const salvo = lerLocal(FOTOS_KEY, null);
  const perfis = salvo && typeof salvo.perfis === "object" && !Array.isArray(salvo.perfis) ? salvo.perfis : {};
  const quantos = Object.keys(perfis).length;
  if (quantos) gravarLocal(FOTOS_KEY, { galeria: Array.isArray(salvo.galeria) ? salvo.galeria : [] });
  return quantos;
}

export const fotosDaPessoa = (galeria, tipo, id) => galeria.filter((f) => (f.pessoas || []).includes(chaveDe(tipo, id)));
