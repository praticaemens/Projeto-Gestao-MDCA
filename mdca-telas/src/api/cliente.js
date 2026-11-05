/* Cliente HTTP único: nenhuma tela chama `fetch` direto. Mesmas decisões de
   pessoas/frontend/src/api/cliente.ts. O token fica só em memória, de propósito:
   em localStorage qualquer XSS o leria. Recarregar a página exige novo login. */

export class ErroDaApi extends Error {
  constructor(status, codigo, mensagem, detalhes = []) {
    super(mensagem);
    this.name = "ErroDaApi";
    this.status = status;
    this.codigo = codigo;
    this.detalhes = detalhes;
  }
}

/* Cada login abre uma sessão nova. Trocar de sessão cancela as chamadas da
   anterior, e um 401 só derruba a sessão que fez a chamada — uma resposta
   atrasada da conta que saiu não pode deslogar a que entrou. */
let sessao = { token: null, controle: new AbortController() };
let aoPerderSessao = null;

export function definirToken(token) {
  sessao.controle.abort();
  sessao = { token, controle: new AbortController() };
}
export function aoExpirarSessao(callback) { aoPerderSessao = callback; }

export const cancelada = (erro) => erro?.codigo === "sessao_encerrada";

/** O que mostrar ao usuário: o motivo do campo, quando o servidor disser qual. */
export function mensagemDeErro(erro) {
  return erro?.detalhes?.[0]?.erro || erro?.message || "Algo deu errado. Tente de novo.";
}

async function enviar(url, { metodo = "GET", corpo, arquivo, semAutenticacao = false } = {}) {
  const minha = sessao;
  const headers = {};
  if (corpo !== undefined) headers["Content-Type"] = "application/json";
  if (!semAutenticacao && minha.token) headers.Authorization = `Bearer ${minha.token}`;
  let body;
  if (corpo !== undefined) body = JSON.stringify(corpo);
  if (arquivo) {
    // Sem Content-Type manual: o navegador acrescenta o boundary do multipart.
    body = new FormData();
    body.append("arquivo", arquivo);
  }

  let resposta;
  try {
    resposta = await fetch(url, { method: metodo, headers, body, signal: minha.controle.signal });
  } catch {
    if (minha.controle.signal.aborted) throw new ErroDaApi(0, "sessao_encerrada", "A sessão foi encerrada.");
    throw new ErroDaApi(0, "rede_indisponivel", "Não foi possível falar com o servidor.");
  }
  if (minha !== sessao) throw new ErroDaApi(0, "sessao_encerrada", "A sessão foi encerrada.");

  if (resposta.status === 401 && !semAutenticacao) {
    // Token expirado ou acesso revogado no módulo pessoas.
    definirToken(null);
    aoPerderSessao?.();
  }
  return resposta;
}

async function erroDe(resposta) {
  let envelope = null;
  try { envelope = await resposta.json(); } catch { /* resposta que não é JSON: mensagem genérica abaixo */ }
  const e = envelope?.erro;
  return new ErroDaApi(resposta.status, e?.codigo ?? "erro_desconhecido", e?.mensagem ?? "Algo deu errado. Tente de novo.", e?.detalhes ?? []);
}

export async function requisitar(url, opcoes) {
  const resposta = await enviar(url, opcoes);
  if (!resposta.ok) throw await erroDe(resposta);
  if (resposta.status === 204) return undefined;
  try {
    return await resposta.json();
  } catch {
    throw new ErroDaApi(resposta.status, "resposta_invalida", "O servidor respondeu algo inesperado. Avise quem cuida do sistema.");
  }
}

export async function baixarArquivo(url) {
  const resposta = await enviar(url);
  if (!resposta.ok) throw await erroDe(resposta);
  return resposta.blob();
}
