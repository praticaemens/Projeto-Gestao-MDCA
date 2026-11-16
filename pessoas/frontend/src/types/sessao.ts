/**
 * Papéis de acesso — lista fechada, espelha `papel.codigo` no backend
 * e docs/PERSONAS.md. Papel novo entra primeiro em PERSONAS.md.
 */
// `tesouraria` e `diretoria` sao do modulo financeiro: desde a migration 0008
// a lista de papeis e uma so para os dois modulos (docs/PERSONAS.md).
export const PAPEIS = ["admin", "coordenacao", "educador", "psicologo", "tesouraria", "diretoria"] as const;
export type Papel = (typeof PAPEIS)[number];

/** Usuário logado, como o backend devolve em GET /auth/eu. */
export interface UsuarioLogado {
  id: number;
  nome: string;
  email: string;
  papeis: Papel[];
}

export interface RespostaLogin {
  token: string;
  usuario: UsuarioLogado;
}
