import type { Papel } from "./sessao";

/** Espelha `pessoas.usuario` + os papéis concedidos (spec 001). */
export interface Usuario {
  id: number;
  nome: string;
  email: string;
  /** RN01: usuário nunca é excluído — perde o acesso ficando inativo. */
  ativo: boolean;
  papeis: Papel[];
  criadoEm: string;
}
