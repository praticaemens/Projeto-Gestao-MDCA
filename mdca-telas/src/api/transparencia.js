import { API_FINANCEIRO } from "./config.js";
import { requisitar } from "./cliente.js";

const URL_PUBLICA = `${API_FINANCEIRO}/transparencia/publica`;
const URL_ADMIN = `${API_FINANCEIRO}/transparencia`;

export const obterTransparenciaPublica = () =>
  requisitar(URL_PUBLICA, { semAutenticacao: true });

export const listarMapeamentosPublicos = () =>
  requisitar(`${URL_ADMIN}/categorias`);

export const salvarMapeamentoPublico = (categoriaId, rotuloPublico) =>
  requisitar(`${URL_ADMIN}/categorias/${categoriaId}`, {
    metodo: "PUT",
    corpo: { rotuloPublico },
  });

export const removerMapeamentoPublico = (categoriaId) =>
  requisitar(`${URL_ADMIN}/categorias/${categoriaId}`, { metodo: "DELETE" });

export const publicarTransparenciaAgora = () =>
  requisitar(`${URL_ADMIN}/publicar`, { metodo: "POST" });
