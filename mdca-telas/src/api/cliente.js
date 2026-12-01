/* Cliente HTTP único: nenhuma tela chama `fetch` direto. Mesmas decisões de
   pessoas/frontend/src/api/cliente.ts.

   O token mora em `sessionStorage` (decisão de 2026-12-01, revendo a anterior
   de guardá-lo só em memória). O motivo da regra antiga continua válido —
   qualquer XSS leria o que está em armazenamento —, mas custava um login a
   cada F5, e a medida do risco neste app não sustentava o preço: zero
   `dangerouslySetInnerHTML`, zero `innerHTML`, zero `eval`, quatro
   dependências de runtime, e os dois `href` dinâmicos são uma constante e um
   `tel:` que filtra tudo que não é dígito.

   `sessionStorage` e não `localStorage` de propósito: sobrevive ao recarregar,
   morre ao fechar a aba. É o que foi pedido, com a menor janela de exposição.

   Só o TOKEN é guardado. Nome, e-mail e permissões não vão para o navegador:
   quem reabre a página busca isso de novo em `GET /auth/eu`.

   O que continua segurando o risco: toda rota protegida confere `usuario.ativo`
   no banco a cada requisição, então revogar acesso vale no próximo clique
   mesmo com token guardado; e o token expira em 10 horas. */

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
const CHAVE_TOKEN = "mdca-sessao";

/* Em aba anônima, com armazenamento bloqueado ou durante um preview, ler e
   escrever aqui pode lançar. Nesses casos a sessão volta a valer só em
   memória, que é o comportamento antigo — degrada, não quebra. */
function lerTokenGuardado() {
  try { return sessionStorage.getItem(CHAVE_TOKEN); } catch { return null; }
}

function guardarToken(token) {
  try {
    if (token) sessionStorage.setItem(CHAVE_TOKEN, token);
    else sessionStorage.removeItem(CHAVE_TOKEN);
  } catch { /* sem armazenamento: a sessão vale só enquanto a página viver */ }
}

let sessao = { token: null, controle: new AbortController() };
let aoPerderSessao = null;

/** Houve login nesta aba? O App usa para decidir se tenta retomar no boot. */
export function temTokenGuardado() { return !!lerTokenGuardado(); }

/** Adota o token guardado como o da sessao atual, sem apagar nada.
    Explicito de proposito: ler o armazenamento na carga do modulo funcionava
    no navegador, mas deixava o unico caminho de retomada invisivel — nao dava
    para exercita-lo sem recarregar o modulo inteiro, e teste que precisa disso
    acaba testando o proprio `jest`. Aqui o App pede, e da para ver. */
export function retomarTokenGuardado() {
  const token = lerTokenGuardado();
  if (token) sessao = { token, controle: new AbortController() };
  return !!token;
}

export function definirToken(token) {
  sessao.controle.abort();
  guardarToken(token);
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
