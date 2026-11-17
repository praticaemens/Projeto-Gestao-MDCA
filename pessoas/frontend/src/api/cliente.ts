import { ErroDaApi, type CorpoErro } from "@/types/api";

/**
 * Cliente HTTP único do módulo. NENHUM componente chama `fetch` direto —
 * se chamar, perde Bearer, tratamento de 401 e desembrulho de erro, e
 * cada tela passa a errar de um jeito diferente.
 *
 * Fluxo: componente → hook em src/api/<recurso>.ts → estas funções.
 */

/**
 * Qual backend atende a chamada. São dois, de times diferentes: o de pessoas
 * (deste módulo) e o do financeiro. Ver `src/api/financeiro.ts` para a regra
 * de fronteira — só aquele arquivo usa `"financeiro"`.
 */
export type Servico = "pessoas" | "financeiro";

/**
 * Tira espaço em volta e barra no fim antes de montar a URL.
 *
 * Não é preciosismo: em 2026-11-10 o site saiu do ar porque o valor no painel
 * do Cloudflare tinha UM espaço à esquerda. O build aceitou, o bundle ficou
 * com `fetch(" https://...")` e toda chamada morreu. A mensagem no navegador
 * não dizia nada sobre espaço. Custa três linhas conferir aqui.
 */
export function normalizarBase(valor: string | undefined, padrao: string): string {
  const limpo = (valor ?? "").trim().replace(/\/+$/, "");
  return limpo === "" ? padrao : limpo;
}

const BASES: Record<Servico, string> = {
  pessoas: normalizarBase(import.meta.env.VITE_API_URL, "/api/v1"),
  financeiro: normalizarBase(
    import.meta.env.VITE_API_FINANCEIRO_URL,
    "https://mdca-financeiro.onrender.com/api/v1",
  ),
};

/**
 * Token em memória, de propósito — ver frontend/CLAUDE.md, "Sessão e token".
 * Resumo: em localStorage/sessionStorage qualquer XSS lê o token e passa a
 * agir como o usuário, inclusive num perfil `psicologo`. Recarregar a página
 * exige login de novo, e isso é aceito até o backend oferecer cookie de
 * refresh httpOnly.
 */
let tokenAtual: string | null = null;
let aoPerderSessao: (() => void) | null = null;

export function definirToken(token: string | null): void {
  tokenAtual = token;
}

/** Registrado uma vez pelo ProvedorDeSessao; chamado em qualquer 401. */
export function aoExpirarSessao(callback: () => void): void {
  aoPerderSessao = callback;
}

interface Opcoes {
  metodo?: "GET" | "POST" | "PATCH" | "PUT" | "DELETE";
  corpo?: unknown;
  /** Rotas públicas (só o login, hoje) não mandam Authorization. */
  semAutenticacao?: boolean;
  sinal?: AbortSignal;
  /** Backend que responde. Omitido, é o de pessoas. */
  servico?: Servico;
}

export async function requisitar<T>(caminho: string, opcoes: Opcoes = {}): Promise<T> {
  const { metodo = "GET", corpo, semAutenticacao = false, sinal, servico = "pessoas" } = opcoes;

  const cabecalhos = new Headers({ Accept: "application/json" });
  if (corpo !== undefined) cabecalhos.set("Content-Type", "application/json");
  if (!semAutenticacao && tokenAtual) cabecalhos.set("Authorization", `Bearer ${tokenAtual}`);

  let resposta: Response;
  try {
    resposta = await fetch(`${BASES[servico]}${caminho}`, {
      method: metodo,
      headers: cabecalhos,
      body: corpo === undefined ? undefined : JSON.stringify(corpo),
      signal: sinal,
    });
  } catch {
    // Rede fora, DNS, CORS. Mensagem genérica: não vaza URL nem detalhe interno.
    throw new ErroDaApi(0, "rede_indisponivel", "Não foi possível falar com o servidor.");
  }

  if (resposta.status === 401 && !semAutenticacao) {
    // Token expirado OU usuário desativado (US-04, revogação imediata).
    definirToken(null);
    aoPerderSessao?.();
  }

  if (resposta.status === 204) return undefined as T;

  const texto = await resposta.text();
  let dados: unknown = null;
  if (texto) {
    try {
      dados = JSON.parse(texto);
    } catch {
      // Resposta que nao e JSON quase nunca vem da nossa API — vem de um
      // proxy, de uma pagina de erro, ou de o frontend estar chamando a si
      // mesmo porque `VITE_API_URL` nao entrou no build (aconteceu em
      // 2026-10-01). Sem este caso, o `JSON.parse` estoura um SyntaxError
      // solto e a tela culpa a senha do usuario.
      throw new ErroDaApi(
        resposta.status,
        "resposta_invalida",
        "O servidor respondeu algo inesperado. Avise quem cuida do sistema.",
      );
    }
  }

  if (!resposta.ok) {
    const envelope = dados as Partial<CorpoErro> | null;
    const erro = envelope?.erro;
    throw new ErroDaApi(
      resposta.status,
      erro?.codigo ?? "erro_desconhecido",
      erro?.mensagem ?? "Algo deu errado. Tente de novo.",
      erro?.detalhes ?? [],
    );
  }

  return dados as T;
}

/** Monta query string ignorando undefined/null. */
export function query(parametros: Record<string, string | number | undefined | null>): string {
  const busca = new URLSearchParams();
  for (const [chave, valor] of Object.entries(parametros)) {
    if (valor !== undefined && valor !== null && valor !== "") busca.set(chave, String(valor));
  }
  const s = busca.toString();
  return s ? `?${s}` : "";
}

/** Erro de rede/CORS, igual para as três funções: não vaza URL nem detalhe interno. */
function erroDeRede(): ErroDaApi {
  return new ErroDaApi(0, "rede_indisponivel", "Não foi possível falar com o servidor.");
}

/** 401 derruba a sessão em qualquer uma das três funções. */
function tratarSessao(resposta: Response, semAutenticacao: boolean): void {
  if (resposta.status === 401 && !semAutenticacao) {
    definirToken(null);
    aoPerderSessao?.();
  }
}

/**
 * Envia UM arquivo em `multipart/form-data`, campo `arquivo`.
 *
 * Separado de `requisitar` porque o corpo não é JSON: o `Content-Type` tem de
 * sair do objeto, com o boundary que o navegador escolhe. Se for definido à
 * mão, o boundary não entra e o servidor responde 422 sem explicar por quê.
 *
 * Único uso hoje: comprovante de lançamento (`PUT .../comprovante`).
 */
export async function enviarArquivo<T>(
  caminho: string,
  arquivo: File,
  opcoes: { metodo?: "POST" | "PUT"; servico?: Servico; sinal?: AbortSignal } = {},
): Promise<T> {
  const { metodo = "PUT", servico = "pessoas", sinal } = opcoes;

  const corpo = new FormData();
  corpo.append("arquivo", arquivo);

  const cabecalhos = new Headers({ Accept: "application/json" });
  if (tokenAtual) cabecalhos.set("Authorization", `Bearer ${tokenAtual}`);

  let resposta: Response;
  try {
    resposta = await fetch(`${BASES[servico]}${caminho}`, {
      method: metodo,
      headers: cabecalhos,
      body: corpo,
      signal: sinal,
    });
  } catch {
    throw erroDeRede();
  }

  tratarSessao(resposta, false);

  const texto = await resposta.text();
  let dados: unknown = null;
  if (texto) {
    try {
      dados = JSON.parse(texto);
    } catch {
      throw new ErroDaApi(
        resposta.status,
        "resposta_invalida",
        "O servidor respondeu algo inesperado. Avise quem cuida do sistema.",
      );
    }
  }

  if (!resposta.ok) {
    const envelope = dados as Partial<CorpoErro> | null;
    const erro = envelope?.erro;
    throw new ErroDaApi(
      resposta.status,
      erro?.codigo ?? "erro_desconhecido",
      erro?.mensagem ?? "Não foi possível enviar o arquivo.",
      erro?.detalhes ?? [],
    );
  }

  return dados as T;
}

/**
 * Baixa conteúdo binário (comprovante, CSV) como `Blob`.
 *
 * Não dá para apontar um `<a href>` direto para a rota: ela exige
 * `Authorization`, e o navegador não manda cabeçalho em navegação. Então a
 * resposta vem por fetch e vira um object URL de vida curta.
 *
 * Em erro o corpo É JSON (o envelope de sempre), mesmo numa rota binária.
 */
export async function baixarArquivo(
  caminho: string,
  opcoes: { servico?: Servico; sinal?: AbortSignal } = {},
): Promise<Blob> {
  const { servico = "pessoas", sinal } = opcoes;

  const cabecalhos = new Headers();
  if (tokenAtual) cabecalhos.set("Authorization", `Bearer ${tokenAtual}`);

  let resposta: Response;
  try {
    resposta = await fetch(`${BASES[servico]}${caminho}`, {
      method: "GET",
      headers: cabecalhos,
      signal: sinal,
    });
  } catch {
    throw erroDeRede();
  }

  tratarSessao(resposta, false);

  if (!resposta.ok) {
    let erro: CorpoErro["erro"] | undefined;
    try {
      erro = ((await resposta.json()) as Partial<CorpoErro>).erro;
    } catch {
      erro = undefined;
    }
    throw new ErroDaApi(
      resposta.status,
      erro?.codigo ?? "erro_desconhecido",
      erro?.mensagem ?? "Não foi possível baixar o arquivo.",
      erro?.detalhes ?? [],
    );
  }

  return await resposta.blob();
}
