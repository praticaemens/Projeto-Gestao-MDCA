/**
 * Formatos do contrato de API — PADROES_TECNICOS.md §2.
 * Se o backend mudar o envelope, muda AQUI e o TypeScript aponta
 * todos os lugares afetados. É esse o motivo de existir este arquivo.
 */

/** Envelope de erro: { "erro": { "codigo", "mensagem", "detalhes" } } */
export interface CorpoErro {
  erro: {
    /** Código estável, para o código reagir. Nunca compare pela mensagem. */
    codigo: string;
    /** Texto para humano — pode ser exibido ao usuário. */
    mensagem: string;
    detalhes?: unknown[];
  };
}

/** Envelope de lista: { "itens", "total", "pagina", "tamanho" } */
export interface Pagina<T> {
  itens: T[];
  total: number;
  pagina: number;
  tamanho: number;
}

export interface ParametrosDePagina {
  pagina?: number;
  tamanho?: number;
}

/**
 * Erro vindo da API, já desembrulhado. Toda chamada que falha joga isto —
 * nunca uma string solta, nunca o Response cru.
 */
export class ErroDaApi extends Error {
  constructor(
    readonly status: number,
    readonly codigo: string,
    mensagem: string,
    readonly detalhes: unknown[] = [],
  ) {
    super(mensagem);
    this.name = "ErroDaApi";
  }

  /** 401: token ausente, inválido, expirado, ou usuário desativado (US-04). */
  get naoAutenticado(): boolean {
    return this.status === 401;
  }

  /** 403: autenticado, mas o papel não permite. RBAC quem decide é o backend. */
  get semPermissao(): boolean {
    return this.status === 403;
  }

  /** 429: rate limit (ex.: tentativas de login). */
  get excedeuTentativas(): boolean {
    return this.status === 429;
  }
}
