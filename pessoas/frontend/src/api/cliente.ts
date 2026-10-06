import { ErroDaApi, type CorpoErro } from "@/types/api";

/**
 * Cliente HTTP único do módulo. NENHUM componente chama `fetch` direto —
 * se chamar, perde Bearer, tratamento de 401 e desembrulho de erro, e
 * cada tela passa a errar de um jeito diferente.
 *
 * Fluxo: componente → hook em src/api/<recurso>.ts → estas funções.
 */

const BASE = import.meta.env.VITE_API_URL ?? "/api/v1";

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
  metodo?: "GET" | "POST" | "PATCH" | "DELETE";
  corpo?: unknown;
  /** Rotas públicas (só o login, hoje) não mandam Authorization. */
  semAutenticacao?: boolean;
  sinal?: AbortSignal;
}

export async function requisitar<T>(caminho: string, opcoes: Opcoes = {}): Promise<T> {
  const { metodo = "GET", corpo, semAutenticacao = false, sinal } = opcoes;

  const cabecalhos = new Headers({ Accept: "application/json" });
  if (corpo !== undefined) cabecalhos.set("Content-Type", "application/json");
  if (!semAutenticacao && tokenAtual) cabecalhos.set("Authorization", `Bearer ${tokenAtual}`);

  let resposta: Response;
  try {
    resposta = await fetch(`${BASE}${caminho}`, {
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
